import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import {
  apellidosDelPadron,
  esCorreoInstitucional,
  ESCUELA,
  ROLES_AL_REGISTRARSE,
} from '@convoca/compartido';
import { env } from '../../config/env.js';
import { fechaLima } from '../../dominio/tiempo-lima.js';
import type { Prisma, PropositoCodigo } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { enlaceWeb, enviarCorreo } from '../../lib/correo.js';
import { hashPassword } from '../../lib/password.js';
import { prisma, transaccion } from '../../lib/prisma.js';
import type { PerfilUsuario, SesionEmitida } from '../auth/auth.schema.js';
import { correoActivo } from '../ajustes/ajustes.service.js';
import { abrirSesion, revocarSesionesDe } from '../auth/auth.service.js';
import {
  CODIGO_CORREO,
  MENSAJE_FUERA_DEL_PADRON,
  type CambiarContrasena,
  type CodigoEnviado,
  type CompletarRegistro,
  type CuentaSolicitada,
  type DatosDelPadron,
  type SolicitarCuenta,
  type TipoParaRegistro,
  type VerificarCodigo,
} from './cuentas.schema.js';
import { cerradoEnDemo } from '../../lib/demo.js';

// La demo no crea cuentas ni recupera contrasenas: no envia correos y sus cuentas son fijas.
const SIN_CUENTAS_NUEVAS =
  'En la demo no se crean cuentas: entra con una de las cuentas de prueba.';
const SIN_RECUPERACION =
  'En la demo no se cambian contraseñas: pide la de las cuentas de prueba a quien te la compartió.';

/**
 * Registro de estudiantes con su correo institucional y recuperacion de contrasena. El
 * correo de un estudiante se puede adivinar con la regla de la UNDAC, asi que hay que probar
 * que es suyo: un codigo de 6 digitos enviado a ese buzon, que vence a los 15 minutos y
 * admite 5 intentos. Del codigo solo se guarda su HMAC.
 */

const MINUTO = 60_000;

// ---------------------------------------------------------------------------
// Codigos
// ---------------------------------------------------------------------------

function hmacCodigo(correo: string, proposito: PropositoCodigo, codigo: string): string {
  return createHmac('sha256', env.JWT_SECRET)
    .update(`codigo-correo:${proposito}:${correo}:${codigo}`)
    .digest('hex');
}

const coincide = (a: string, b: string): boolean =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

const fueraDelPadron = (): AppError =>
  new AppError(404, 'FUERA_DEL_PADRON', MENSAJE_FUERA_DEL_PADRON);

const yaRegistrado = (): AppError =>
  new AppError(
    409,
    'YA_REGISTRADO',
    'Este correo ya tiene una cuenta. Entra con tu contraseña o usa «Olvidé mi contraseña».',
  );

const cuentaPendiente = (): AppError =>
  new AppError(
    409,
    'CUENTA_PENDIENTE',
    'Ya pediste una cuenta con este correo: está pendiente de aprobación.',
  );

/** Con codigo solo si hay correo; sin correo, la cuenta se pide y la aprueba un ADMIN. */
async function exigirCorreo(): Promise<void> {
  if (!(await correoActivo())) {
    throw new AppError(
      409,
      'SIN_CORREO',
      'Por ahora no enviamos códigos: crea tu cuenta y la administración la aprueba.',
    );
  }
}

const ASUNTOS: Record<PropositoCodigo, string> = {
  REGISTRO: 'Tu código para crear tu cuenta en Convoca',
  RECUPERACION: 'Tu código para cambiar tu contraseña de Convoca',
};

/** Asunto y texto del correo que lleva el codigo; por defecto, el del proposito. */
interface Mensaje {
  minutos: number;
  asunto: string;
  texto: (codigo: string) => string[];
  /** Texto del boton; su enlace abre la pantalla del proposito en el paso del codigo. */
  boton: string;
}

/** Donde se escribe el codigo de cada proposito (la pantalla lo abre ya en ese paso). */
const PANTALLAS: Record<PropositoCodigo, string> = {
  REGISTRO: '/registro',
  RECUPERACION: '/recuperar',
};

const BOTONES: Record<PropositoCodigo, string> = {
  REGISTRO: 'Crear mi cuenta',
  RECUPERACION: 'Cambiar mi contraseña',
};

const mensajeDe = (proposito: PropositoCodigo): Mensaje => ({
  minutos: CODIGO_CORREO.minutosVigencia,
  asunto: ASUNTOS[proposito],
  boton: BOTONES[proposito],
  texto: (codigo) => [
    `Tu código es: ${codigo}`,
    '',
    `Vence en ${CODIGO_CORREO.minutosVigencia} minutos. Si no lo pediste, ignora este correo:`,
    'nadie puede usar tu cuenta sin este código.',
  ],
});

/**
 * Crea un codigo nuevo (anula los anteriores sin usar) y lo envia. Limites: uno por minuto y
 * CODIGO_CORREO.enviosPorHora por hora, por correo y proposito.
 */
async function emitirCodigo(
  correo: string,
  proposito: PropositoCodigo,
  mensaje: Mensaje = mensajeDe(proposito),
): Promise<CodigoEnviado> {
  const ahora = Date.now();
  const recientes = await prisma.codigoVerificacion.findMany({
    where: { correo, proposito, creadoEn: { gt: new Date(ahora - 60 * MINUTO) } },
    orderBy: { creadoEn: 'desc' },
    select: { creadoEn: true },
  });
  const ultimo = recientes[0]?.creadoEn.getTime();
  const esperaMs = CODIGO_CORREO.segundosEntreEnvios * 1000;
  if (ultimo !== undefined && ahora - ultimo < esperaMs) {
    const segundos = Math.ceil((ultimo + esperaMs - ahora) / 1000);
    throw new AppError(
      429,
      'ESPERA_REENVIO',
      `Espera ${segundos} segundos antes de pedir otro código.`,
    );
  }
  if (recientes.length >= CODIGO_CORREO.enviosPorHora) {
    throw new AppError(
      429,
      'DEMASIADOS_CODIGOS',
      'Pediste demasiados códigos. Intenta de nuevo en una hora.',
    );
  }

  const codigo = String(randomInt(0, 10 ** CODIGO_CORREO.digitos)).padStart(
    CODIGO_CORREO.digitos,
    '0',
  );
  const expiraEn = new Date(ahora + mensaje.minutos * MINUTO);
  await transaccion(async (tx) => {
    await tx.codigoVerificacion.updateMany({
      where: { correo, proposito, usadoEn: null },
      data: { usadoEn: new Date(ahora) },
    });
    await tx.codigoVerificacion.create({
      data: { correo, proposito, codigoHash: hmacCodigo(correo, proposito, codigo), expiraEn },
    });
  });

  await enviarCorreo({
    para: correo,
    asunto: mensaje.asunto,
    texto: [...mensaje.texto(codigo), '', `Convoca · ${ESCUELA.corto}`].join('\n'),
    boton: {
      texto: mensaje.boton,
      url: enlaceWeb(PANTALLAS[proposito], { correo, paso: 'codigo' }),
    },
  });
  return {
    venceEn: expiraEn.toISOString(),
    reenviarDesde: new Date(ahora + esperaMs).toISOString(),
  };
}

/**
 * Comprueba el codigo vigente de ese correo. Un intento fallido se cuenta fuera de cualquier
 * transaccion (no se deshace); al quinto, el codigo queda anulado.
 */
async function comprobarCodigo(
  { correo, codigo }: VerificarCodigo,
  proposito: PropositoCodigo,
): Promise<{ id: number }> {
  const vigente = await prisma.codigoVerificacion.findFirst({
    where: { correo, proposito, usadoEn: null },
    orderBy: { creadoEn: 'desc' },
    select: { id: true, codigoHash: true, expiraEn: true, intentos: true },
  });
  if (!vigente) {
    throw new AppError(400, 'CODIGO_INVALIDO', 'Ese código ya no sirve: pide uno nuevo.');
  }
  if (vigente.expiraEn <= new Date()) {
    throw new AppError(410, 'CODIGO_VENCIDO', 'El código venció: pide uno nuevo.');
  }
  if (vigente.intentos >= CODIGO_CORREO.intentosMaximos) {
    throw new AppError(429, 'CODIGO_AGOTADO', 'Agotaste los intentos: pide un código nuevo.');
  }
  if (coincide(vigente.codigoHash, hmacCodigo(correo, proposito, codigo))) return vigente;

  const intentos = vigente.intentos + 1;
  await prisma.codigoVerificacion.updateMany({
    where: { id: vigente.id, intentos: vigente.intentos },
    data: {
      intentos,
      ...(intentos >= CODIGO_CORREO.intentosMaximos ? { usadoEn: new Date() } : {}),
    },
  });
  const quedan = CODIGO_CORREO.intentosMaximos - intentos;
  if (quedan <= 0) {
    throw new AppError(429, 'CODIGO_AGOTADO', 'Agotaste los intentos: pide un código nuevo.');
  }
  throw new AppError(
    400,
    'CODIGO_INCORRECTO',
    `Código incorrecto. Te ${quedan === 1 ? 'queda 1 intento' : `quedan ${quedan} intentos`}.`,
  );
}

// ---------------------------------------------------------------------------
// Registro de estudiantes
// ---------------------------------------------------------------------------

/** La fila del padron de quien puede registrarse con ese correo (o el error que corresponde). */
async function filaParaRegistro(correo: string) {
  if (!esCorreoInstitucional(correo)) throw fueraDelPadron();
  const fila = await prisma.padronEstudiante.findUnique({
    where: { correo },
    select: {
      id: true,
      estado: true,
      nombres: true,
      apellidoPaterno: true,
      apellidoMaterno: true,
      anioIngreso: true,
      correo: true,
      tipo: true,
    },
  });
  if (!fila || fila.estado === 'RETIRADO') throw fueraDelPadron();
  if (fila.estado === 'REGISTRADO') throw yaRegistrado();
  // Una cuenta con ese correo creada por otra via (p. ej. personal) tambien lo bloquea, y una
  // pedida sin correo que todavia espera al ADMIN lo dice.
  const cuenta = await prisma.usuario.findUnique({
    where: { email: correo },
    select: { pendienteAprobacion: true },
  });
  if (cuenta?.pendienteAprobacion) throw cuentaPendiente();
  if (cuenta) throw yaRegistrado();
  return fila;
}

export async function pedirCodigoRegistro(correo: string): Promise<CodigoEnviado> {
  cerradoEnDemo(SIN_CUENTAS_NUEVAS);
  await filaParaRegistro(correo);
  await exigirCorreo();
  return emitirCodigo(correo, 'REGISTRO');
}

const datosDelPadron = (fila: Awaited<ReturnType<typeof filaParaRegistro>>): DatosDelPadron => ({
  nombres: fila.nombres,
  apellidos: apellidosDelPadron(fila),
  correo: fila.correo,
  tipo: fila.tipo,
  anioIngreso: fila.anioIngreso,
});

/** Paso 2: el codigo es correcto. No lo consume; devuelve el nombre que viene del padron. */
export async function verificarCodigoRegistro(datos: VerificarCodigo): Promise<DatosDelPadron> {
  cerradoEnDemo(SIN_CUENTAS_NUEVAS);
  const fila = await filaParaRegistro(datos.correo);
  await exigirCorreo();
  await comprobarCodigo(datos, 'REGISTRO');
  await prisma.codigoVerificacion.updateMany({
    where: { correo: datos.correo, proposito: 'REGISTRO', usadoEn: null, verificadoEn: null },
    data: { verificadoEn: new Date() },
  });
  return datosDelPadron(fila);
}

type FilaRegistro = Awaited<ReturnType<typeof filaParaRegistro>>;
type Perfil = Pick<CompletarRegistro, 'ciclo' | 'telefono' | 'intereses' | 'tecnologias'>;

/** El semestre se exige a un estudiante; a un docente no se le pide. */
function exigirSemestre(fila: FilaRegistro, perfil: Perfil): void {
  if (fila.tipo === 'ESTUDIANTE' && perfil.ciclo === null) {
    throw AppError.solicitudInvalida('Elige el semestre que cursas');
  }
}

/**
 * Crea la cuenta de quien esta en el padron: ESTUDIANTE, o DOCENTE y TUTOR si es docente;
 * nombre del padron y el perfil que completa. Pendiente: inactiva hasta que la apruebe un
 * ADMIN (y su fila del padron sigue PENDIENTE hasta entonces).
 */
async function crearCuentaDelPadron(
  tx: Prisma.TransactionClient,
  fila: FilaRegistro,
  perfil: Perfil,
  passwordHash: string,
  pendiente: boolean,
): Promise<number> {
  const estudiante = fila.tipo === 'ESTUDIANTE';
  const hoy = new Date(`${fechaLima(new Date())}T00:00:00Z`);
  const { nombres, apellidos } = datosDelPadron(fila);
  const usuario = await tx.usuario.create({
    data: {
      email: fila.correo,
      nombres,
      apellidos,
      passwordHash,
      activo: !pendiente,
      pendienteAprobacion: pendiente,
      // A un docente solo se le piden celular e intereses.
      ciclo: estudiante ? perfil.ciclo : null,
      telefono: perfil.telefono,
      intereses: perfil.intereses,
      tecnologias: estudiante ? perfil.tecnologias : [],
      roles: {
        create: ROLES_AL_REGISTRARSE[fila.tipo].map((rol) => ({ rol, vigenteDesde: hoy })),
      },
    },
    select: { id: true },
  });
  return usuario.id;
}

/**
 * Une la cuenta con su fila del padron (REGISTRADO) y le pasa las solicitudes en las que ya
 * figuraba (participantes con su padron_id). La usa el registro con codigo y la aprobacion
 * del ADMIN. Falla con YA_REGISTRADO si la fila ya no esta pendiente.
 */
export async function vincularConPadron(
  tx: Prisma.TransactionClient,
  padronId: number,
  usuarioId: number,
): Promise<void> {
  // Condicion en el WHERE: dos registros a la vez con el mismo correo no crean dos cuentas.
  const marcada = await tx.padronEstudiante.updateMany({
    where: { id: padronId, estado: 'PENDIENTE' },
    data: { estado: 'REGISTRADO', usuarioId },
  });
  if (marcada.count === 0) throw yaRegistrado();
  await tx.participante.updateMany({
    where: { padronId, usuarioId: null },
    data: { usuarioId },
  });
}

/** Carrera contra otro registro con el mismo correo: el unico de usuarios.email. */
function traducirRepetido(error: unknown): never {
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
    throw yaRegistrado();
  }
  throw error;
}

/**
 * Paso 3 con correo: crea la cuenta, la une al padron y consume el codigo; todo o nada.
 */
export async function completarRegistro(
  datos: CompletarRegistro,
): Promise<SesionEmitida & { usuario: PerfilUsuario }> {
  cerradoEnDemo(SIN_CUENTAS_NUEVAS);
  const fila = await filaParaRegistro(datos.correo);
  exigirSemestre(fila, datos);
  await exigirCorreo();
  const codigo = await comprobarCodigo(datos, 'REGISTRO');
  const passwordHash = await hashPassword(datos.password);

  const usuarioId = await transaccion(async (tx) => {
    const { count } = await tx.codigoVerificacion.updateMany({
      where: { id: codigo.id, usadoEn: null },
      data: { usadoEn: new Date() },
    });
    if (count === 0)
      throw new AppError(400, 'CODIGO_INVALIDO', 'Ese código ya no sirve: pide uno nuevo.');
    const id = await crearCuentaDelPadron(tx, fila, datos, passwordHash, false);
    await vincularConPadron(tx, fila.id, id);
    return id;
  }).catch(traducirRepetido);

  return abrirSesion(usuarioId);
}

// ---------------------------------------------------------------------------
// Registro sin correo: la cuenta queda pendiente de aprobacion
// ---------------------------------------------------------------------------

const hayCorreo = (): AppError =>
  AppError.conflicto('Ya enviamos códigos por correo: pide el tuyo para crear tu cuenta.');

/**
 * Sin correo, paso 1: el correo esta en el padron y sin cuenta. Solo dice si es estudiante o
 * docente (para pedirle lo que corresponde); el nombre no, porque nadie probo que el correo
 * sea suyo.
 */
export async function verificarSinCorreo(correo: string): Promise<TipoParaRegistro> {
  cerradoEnDemo(SIN_CUENTAS_NUEVAS);
  const fila = await filaParaRegistro(correo);
  if (await correoActivo()) throw hayCorreo();
  return { tipo: fila.tipo };
}

/**
 * Sin correo, paso 2: crea la cuenta pendiente (inactiva). No abre sesion: entra cuando un
 * ADMIN la aprueba, y si la rechaza el correo queda libre otra vez.
 */
export async function solicitarCuenta(datos: SolicitarCuenta): Promise<CuentaSolicitada> {
  cerradoEnDemo(SIN_CUENTAS_NUEVAS);
  const fila = await filaParaRegistro(datos.correo);
  exigirSemestre(fila, datos);
  if (await correoActivo()) throw hayCorreo();
  const passwordHash = await hashPassword(datos.password);
  await transaccion((tx) => crearCuentaDelPadron(tx, fila, datos, passwordHash, true)).catch(
    traducirRepetido,
  );
  return { pendiente: true };
}

// ---------------------------------------------------------------------------
// Recuperacion de contrasena (cualquier cuenta activa)
// ---------------------------------------------------------------------------

/**
 * Siempre responde igual, exista o no la cuenta: asi no sirve para averiguar que correos
 * tienen cuenta. Solo se envia el codigo a una cuenta activa.
 */
export async function pedirCodigoRecuperacion(correo: string): Promise<CodigoEnviado> {
  cerradoEnDemo(SIN_RECUPERACION);
  if (!(await correoActivo())) {
    throw new AppError(
      409,
      'SIN_CORREO',
      'Por ahora no enviamos códigos por correo: pide a la administración que restablezca tu contraseña.',
    );
  }
  const usuario = await prisma.usuario.findUnique({
    where: { email: correo },
    select: { activo: true },
  });
  if (usuario?.activo) return emitirCodigo(correo, 'RECUPERACION');
  const ahora = Date.now();
  return {
    venceEn: new Date(ahora + CODIGO_CORREO.minutosVigencia * MINUTO).toISOString(),
    reenviarDesde: new Date(ahora + CODIGO_CORREO.segundosEntreEnvios * 1000).toISOString(),
  };
}

/** Cambia la contrasena con el codigo y cierra todas las sesiones abiertas de esa cuenta. */
export async function cambiarContrasena(datos: CambiarContrasena): Promise<void> {
  cerradoEnDemo(SIN_RECUPERACION);
  const codigo = await comprobarCodigo(datos, 'RECUPERACION');
  const usuario = await prisma.usuario.findUnique({
    where: { email: datos.correo },
    select: { id: true, activo: true },
  });
  if (!usuario?.activo) {
    throw new AppError(400, 'CODIGO_INVALIDO', 'Ese código ya no sirve: pide uno nuevo.');
  }
  const passwordHash = await hashPassword(datos.password);
  await transaccion(async (tx) => {
    const { count } = await tx.codigoVerificacion.updateMany({
      where: { id: codigo.id, usadoEn: null },
      data: { usadoEn: new Date() },
    });
    if (count === 0)
      throw new AppError(400, 'CODIGO_INVALIDO', 'Ese código ya no sirve: pide uno nuevo.');
    await tx.usuario.update({ where: { id: usuario.id }, data: { passwordHash } });
  });
  await revocarSesionesDe(usuario.id);
}
