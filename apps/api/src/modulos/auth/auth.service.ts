import { randomBytes, randomUUID } from 'node:crypto';
import { MENSAJE_CUENTA_PENDIENTE, type RolUsuario } from '@convoca/compartido';
import { AppError } from '../../lib/app-error.js';
import { obtenerContexto } from '../../lib/contexto.js';
import { hashPassword, verificarPassword } from '../../lib/password.js';
import { prisma, transaccion, type ClienteTransaccion } from '../../lib/prisma.js';
import {
  DURACION_REFRESH_MS,
  VENTANA_GRACIA_MS,
  cifrarSucesor,
  descifrarSucesor,
  firmarAccessToken,
  generarRefreshToken,
  hashToken,
  verificarAccessToken,
} from '../../lib/tokens.js';
import type {
  CambiarMiContrasena,
  Login,
  PerfilUsuario,
  RolVigente,
  SesionEmitida,
  UsuarioAutenticado,
} from './auth.schema.js';

// ---------------------------------------------------------------------------
// Roles vigentes
// ---------------------------------------------------------------------------

/**
 * Fecha de hoy en Lima como Date a medianoche UTC, que es como Prisma representa las
 * columnas DATE. Un rol vale desde vigente_desde hasta vigente_hasta inclusive.
 */
function hoyEnLima(): Date {
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
  return new Date(`${hoy}T00:00:00Z`);
}

async function consultarRolesVigentes(
  usuarioId: number,
  cliente: ClienteTransaccion | typeof prisma = prisma,
): Promise<RolVigente[]> {
  const hoy = hoyEnLima();
  const filas = await cliente.rolAsignado.findMany({
    where: {
      usuarioId,
      vigenteDesde: { lte: hoy },
      OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: hoy } }],
    },
    orderBy: [{ rol: 'asc' }, { vigenteDesde: 'asc' }],
  });
  return filas.map((fila) => ({
    rol: fila.rol,
    vigenteDesde: fila.vigenteDesde.toISOString().slice(0, 10),
    vigenteHasta: fila.vigenteHasta?.toISOString().slice(0, 10) ?? null,
  }));
}

/**
 * Roles vigentes hoy de cualquier usuario (sin repetir). Dentro de una transaccion, pasale
 * su cliente: pedir otra conexion del pool mientras se tiene una abierta bloquea todo cuando
 * hay tantas transacciones a la vez como conexiones.
 */
export async function rolesVigentesDe(
  usuarioId: number,
  cliente: ClienteTransaccion | typeof prisma = prisma,
): Promise<RolUsuario[]> {
  return [...new Set((await consultarRolesVigentes(usuarioId, cliente)).map((r) => r.rol))];
}

/**
 * Para middleware/auth.ts: el usuario debe existir, estar activo; solo roles vigentes. Dice
 * tambien si todavia tiene la contrasena que le asigno el admin (el middleware lo frena).
 */
export async function usuarioAutenticado(usuarioId: number): Promise<UsuarioAutenticado> {
  const usuario = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    select: { activo: true, debeCambiarContrasena: true },
  });
  if (!usuario?.activo) throw AppError.noAutenticado('La cuenta no existe o esta desactivada');

  return {
    id: usuarioId,
    roles: await rolesVigentesDe(usuarioId),
    debeCambiarContrasena: usuario.debeCambiarContrasena,
  };
}

/**
 * «Cambiar mi contraseña» (con sesion): exige la actual. Quita la obligacion de cambiar la
 * contrasena asignada, cierra todas las sesiones de la cuenta (otro dispositivo con la
 * contrasena vieja queda fuera) y abre una nueva en este.
 */
export async function cambiarMiContrasena(
  usuarioId: number,
  { actual, nueva }: CambiarMiContrasena,
): Promise<SesionEmitida & { usuario: PerfilUsuario }> {
  const usuario = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    select: { passwordHash: true },
  });
  if (!usuario || !(await verificarPassword(actual, usuario.passwordHash))) {
    throw new AppError(400, 'CONTRASENA_ACTUAL_INCORRECTA', 'La contrasena actual no es esa');
  }
  await prisma.usuario.update({
    where: { id: usuarioId },
    data: { passwordHash: await hashPassword(nueva), debeCambiarContrasena: false },
  });
  await revocarSesionesDe(usuarioId);
  return abrirSesion(usuarioId);
}

export async function obtenerPerfil(usuarioId: number): Promise<PerfilUsuario> {
  const usuario = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    select: {
      id: true,
      nombres: true,
      apellidos: true,
      email: true,
      codigoAlumno: true,
      ciclo: true,
      telefono: true,
      fotoUrl: true,
      debeCambiarContrasena: true,
    },
  });
  if (!usuario) throw AppError.noEncontrado('Usuario no encontrado');
  return { ...usuario, roles: await consultarRolesVigentes(usuarioId) };
}

// ---------------------------------------------------------------------------
// Sesion: login, refresh con rotacion, logout
// ---------------------------------------------------------------------------

const credencialesInvalidas = (): AppError =>
  new AppError(401, 'CREDENCIALES_INVALIDAS', 'Email o contrasena incorrectos');

const sesionInvalida = (): AppError =>
  new AppError(401, 'SESION_INVALIDA', 'La sesion no es valida: inicia sesion de nuevo');

// Si el email no existe igual se verifica contra un hash, para que el tiempo de
// respuesta no delate que cuentas existen.
const hashFicticio = hashPassword(randomBytes(16).toString('hex'));

/** Eventos de sesion que la auditoria por trigger no ve (tokens_refresh no se audita). */
async function auditarSesion(
  accion: 'LOGIN' | 'LOGOUT' | 'REFRESH_REUTILIZADO',
  usuarioId: number,
  despues?: { familia: string },
): Promise<void> {
  await prisma.auditoria.create({
    data: {
      usuarioId,
      accion,
      entidad: 'usuarios',
      entidadId: String(usuarioId),
      // Nunca tokens ni hashes de tokens: a lo sumo el id de la familia (sesion).
      ...(despues ? { despues } : {}),
      ip: obtenerContexto()?.ip ?? null,
    },
  });
}

async function emitirRefresh(usuarioId: number, familia: string): Promise<string> {
  const refreshToken = generarRefreshToken();
  await prisma.tokenRefresh.create({
    data: {
      usuarioId,
      familia,
      hash: hashToken(refreshToken),
      expiraEn: new Date(Date.now() + DURACION_REFRESH_MS),
    },
  });
  return refreshToken;
}

async function revocarFamilia(familia: string): Promise<void> {
  await prisma.tokenRefresh.updateMany({
    where: { familia, revocadoEn: null },
    data: { revocadoEn: new Date() },
  });
}

export async function iniciarSesion({
  email,
  password,
}: Login): Promise<SesionEmitida & { usuario: PerfilUsuario }> {
  const usuario = await prisma.usuario.findUnique({
    where: { email },
    select: { id: true, passwordHash: true, activo: true, pendienteAprobacion: true },
  });
  const valida = await verificarPassword(password, usuario?.passwordHash ?? (await hashFicticio));
  // Con la contrasena correcta, quien pidio su cuenta sin correo sabe que espera al ADMIN.
  if (usuario && valida && usuario.pendienteAprobacion) {
    throw new AppError(403, 'CUENTA_PENDIENTE', MENSAJE_CUENTA_PENDIENTE);
  }
  // Cuenta desactivada (p. ej. un estudiante RETIRADO del padron): el mismo error que una
  // contrasena incorrecta, para no revelar que cuentas existen.
  if (!usuario || !valida || !usuario.activo) throw credencialesInvalidas();
  return abrirSesion(usuario.id);
}

/** Sesion nueva (login, o recien registrado): refresh de una familia nueva y access. */
export async function abrirSesion(
  usuarioId: number,
): Promise<SesionEmitida & { usuario: PerfilUsuario }> {
  const familia = randomUUID();
  const refreshToken = await emitirRefresh(usuarioId, familia);
  await auditarSesion('LOGIN', usuarioId, { familia });

  return {
    accessToken: await firmarAccessToken(usuarioId),
    refreshToken,
    usuario: await obtenerPerfil(usuarioId),
  };
}

/** Cierra todas las sesiones de un usuario (cambio de contrasena, cuenta desactivada). */
export async function revocarSesionesDe(usuarioId: number): Promise<void> {
  await prisma.tokenRefresh.updateMany({
    where: { usuarioId, revocadoEn: null },
    data: { revocadoEn: new Date() },
  });
}

/** La rotacion perdio la carrera contra otra peticion con el mismo token. */
class RotacionConcurrente extends Error {}

/**
 * Ventana de gracia: si el token ya usado es el inmediatamente anterior (su sucesor
 * sigue vigente y sin usar) y se uso hace menos de VENTANA_GRACIA_MS, devuelve el
 * mismo par que ya se emitio. Cubre dos pestanas que renuevan a la vez o una respuesta
 * que se perdio por la red.
 */
async function parDeGracia(
  refreshToken: string,
  registro: { usadoEn: Date | null; sucesorId: number | null; sucesorCifrado: string | null },
): Promise<SesionEmitida | null> {
  const { usadoEn, sucesorId, sucesorCifrado } = registro;
  if (!usadoEn || sucesorId === null || sucesorCifrado === null) return null;
  if (Date.now() - usadoEn.getTime() > VENTANA_GRACIA_MS) return null;

  const sucesor = await prisma.tokenRefresh.findUnique({
    where: { id: sucesorId },
    select: { usadoEn: true, revocadoEn: true, expiraEn: true },
  });
  if (!sucesor || sucesor.usadoEn || sucesor.revocadoEn || sucesor.expiraEn <= new Date()) {
    return null;
  }
  return descifrarSucesor(refreshToken, sucesorCifrado);
}

async function tratarComoReuso(registro: { usuarioId: number; familia: string }): Promise<never> {
  await revocarFamilia(registro.familia);
  await auditarSesion('REFRESH_REUTILIZADO', registro.usuarioId, { familia: registro.familia });
  throw sesionInvalida();
}

const camposRegistro = {
  id: true,
  usuarioId: true,
  familia: true,
  expiraEn: true,
  usadoEn: true,
  revocadoEn: true,
  sucesorId: true,
  sucesorCifrado: true,
  usuario: { select: { activo: true } },
} as const;

/**
 * Rota el refresh: el presentado queda usado y se emite otro de la misma familia.
 * Presentar uno ya usado (fuera de la ventana de gracia) significa que alguien mas lo
 * tiene o lo tuvo: se revoca esa familia, asi que tanto el atacante como el usuario
 * legitimo deben volver a iniciar sesion en ese dispositivo. Las demas sesiones siguen.
 */
export async function renovarSesion(
  refreshToken: string | undefined,
): Promise<SesionEmitida & { usuario: PerfilUsuario }> {
  const par = await rotarRefresh(refreshToken);
  // El perfil va con la renovacion: al abrir la app, la web no tiene que pedirlo aparte
  // (en un celular con datos moviles cada peticion en cadena son 2 s mas).
  return { ...par, usuario: await obtenerPerfil(await verificarAccessToken(par.accessToken)) };
}

async function rotarRefresh(refreshToken: string | undefined): Promise<SesionEmitida> {
  if (!refreshToken) throw AppError.noAutenticado('No hay sesion para renovar');
  const hash = hashToken(refreshToken);

  const registro = await prisma.tokenRefresh.findUnique({
    where: { hash },
    select: camposRegistro,
  });
  if (!registro || registro.revocadoEn) throw sesionInvalida();

  if (registro.usadoEn) {
    return (await parDeGracia(refreshToken, registro)) ?? tratarComoReuso(registro);
  }
  if (registro.expiraEn <= new Date() || !registro.usuario.activo) {
    await revocarFamilia(registro.familia);
    throw sesionInvalida();
  }

  const par: SesionEmitida = {
    accessToken: await firmarAccessToken(registro.usuarioId),
    refreshToken: generarRefreshToken(),
  };
  try {
    await transaccion(async (tx) => {
      const sucesor = await tx.tokenRefresh.create({
        data: {
          usuarioId: registro.usuarioId,
          familia: registro.familia,
          hash: hashToken(par.refreshToken),
          expiraEn: new Date(Date.now() + DURACION_REFRESH_MS),
        },
        select: { id: true },
      });
      // Condicion en el WHERE: si dos peticiones usan el mismo token a la vez, solo
      // una lo consume. La otra deshace su sucesor y cae en la ventana de gracia.
      const { count } = await tx.tokenRefresh.updateMany({
        where: { id: registro.id, usadoEn: null, revocadoEn: null },
        data: {
          usadoEn: new Date(),
          sucesorId: sucesor.id,
          sucesorCifrado: cifrarSucesor(refreshToken, par),
        },
      });
      if (count === 0) throw new RotacionConcurrente();
    });
  } catch (error) {
    if (!(error instanceof RotacionConcurrente)) throw error;
    const actual = await prisma.tokenRefresh.findUnique({
      where: { hash },
      select: camposRegistro,
    });
    if (actual && !actual.revocadoEn) {
      const deGracia = await parDeGracia(refreshToken, actual);
      if (deGracia) return deGracia;
    }
    return tratarComoReuso(registro);
  }

  return par;
}

/** Idempotente: sin cookie, o con un token desconocido, no hace nada. */
export async function cerrarSesion(refreshToken: string | undefined): Promise<void> {
  if (!refreshToken) return;
  const registro = await prisma.tokenRefresh.findUnique({
    where: { hash: hashToken(refreshToken) },
    select: { usuarioId: true, familia: true, revocadoEn: true },
  });
  if (!registro || registro.revocadoEn) return;

  await revocarFamilia(registro.familia);
  await auditarSesion('LOGOUT', registro.usuarioId, { familia: registro.familia });
}

// ---------------------------------------------------------------------------
// Reglas de pertenencia (las usa middleware/rbac.ts)
// Un recurso inexistente devuelve false: el cliente recibe 403, no 404, para no
// revelar que ids existen.
// ---------------------------------------------------------------------------

/** El solicitante de la solicitud. */
export async function esDuenoDeSolicitud(usuarioId: number, solicitudId: number): Promise<boolean> {
  const total = await prisma.solicitud.count({
    where: { id: solicitudId, solicitanteId: usuarioId },
  });
  return total > 0;
}

/** Roles con los que se puede ser docente responsable (y firmar sus pasos). */
const ROLES_DOCENTE_RESPONSABLE = ['DOCENTE', 'TUTOR'] as const;

/**
 * Firma un paso con este rol: decide quien firma cada nivel de la cadena.
 *   - paso TUTOR o DOCENTE: el docente responsable de la solicitud, con rol DOCENTE o TUTOR
 *     vigente (el mismo requisito que se valida al enviar). No se exige que los
 *     participantes sean sus alumnos: en una visita tecnica el responsable lleva
 *     estudiantes de otros cursos. La excepcion sera la justificacion de inasistencia,
 *     donde el docente saldra del curso de la clase perdida y no de una eleccion del
 *     estudiante.
 *   - cualquier otro paso: quien tiene vigente el rol que el paso pide.
 */
export function firmaElPaso(
  usuario: UsuarioAutenticado,
  rolAprobador: RolUsuario,
  docenteResponsableId: number | null,
): boolean {
  if (rolAprobador === 'TUTOR' || rolAprobador === 'DOCENTE') {
    return (
      docenteResponsableId === usuario.id &&
      ROLES_DOCENTE_RESPONSABLE.some((rol) => usuario.roles.includes(rol))
    );
  }
  return usuario.roles.includes(rolAprobador);
}

/** Ids de quienes firman un paso (para avisarles que les toca). */
export async function firmantesDePaso(
  rolAprobador: RolUsuario,
  docenteResponsableId: number | null,
): Promise<number[]> {
  if (rolAprobador === 'TUTOR' || rolAprobador === 'DOCENTE') {
    return docenteResponsableId === null ? [] : [docenteResponsableId];
  }
  const hoy = hoyEnLima();
  const filas = await prisma.rolAsignado.findMany({
    where: {
      rol: rolAprobador,
      vigenteDesde: { lte: hoy },
      OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: hoy } }],
      usuario: { activo: true },
    },
    distinct: ['usuarioId'],
    select: { usuarioId: true },
  });
  return filas.map((f) => f.usuarioId);
}

/**
 * Le toca firmar: la solicitud esta en revision (ENVIADA / EN_REVISION) y el paso actual
 * es suyo (ver firmaElPaso).
 */
export async function esAprobadorDeSolicitud(
  usuario: UsuarioAutenticado,
  solicitudId: number,
): Promise<boolean> {
  const solicitud = await prisma.solicitud.findUnique({
    where: { id: solicitudId },
    select: { estado: true, pasoActual: true, tipoTramiteId: true, docenteResponsableId: true },
  });
  if (!solicitud || solicitud.pasoActual === null) return false;
  if (solicitud.estado !== 'ENVIADA' && solicitud.estado !== 'EN_REVISION') return false;

  const paso = await prisma.pasoAprobacion.findUnique({
    where: {
      tipoTramiteId_orden: { tipoTramiteId: solicitud.tipoTramiteId, orden: solicitud.pasoActual },
    },
    select: { rolAprobador: true },
  });
  if (!paso) return false;
  return firmaElPaso(usuario, paso.rolAprobador, solicitud.docenteResponsableId);
}

/**
 * Firma la cadena de una solicitud ya enviada: ya decidio en algun paso, o firma alguno de
 * sus pasos (antes, ahora o despues). Puede ver la solicitud y sus clases afectadas.
 */
export async function firmaLaCadena(
  usuario: UsuarioAutenticado,
  solicitudId: number,
): Promise<boolean> {
  const solicitud = await prisma.solicitud.findUnique({
    where: { id: solicitudId },
    select: {
      estado: true,
      docenteResponsableId: true,
      tipoTramite: { select: { pasos: { select: { rolAprobador: true } } } },
      _count: { select: { aprobaciones: { where: { aprobadorId: usuario.id } } } },
    },
  });
  if (!solicitud || solicitud.estado === 'BORRADOR') return false;
  if (solicitud._count.aprobaciones > 0) return true;
  return solicitud.tipoTramite.pasos.some((p) =>
    firmaElPaso(usuario, p.rolAprobador, solicitud.docenteResponsableId),
  );
}

export async function esCreadorDeEvento(usuarioId: number, eventoId: number): Promise<boolean> {
  const total = await prisma.evento.count({ where: { id: eventoId, creadoPorId: usuarioId } });
  return total > 0;
}

export async function esDocenteDeCurso(usuarioId: number, cursoId: number): Promise<boolean> {
  const total = await prisma.curso.count({ where: { id: cursoId, docenteId: usuarioId } });
  return total > 0;
}

/** Miembro activo o lider del equipo. */
export async function esMiembroDeEquipo(usuarioId: number, equipoId: number): Promise<boolean> {
  const total = await prisma.equipo.count({
    where: {
      id: equipoId,
      OR: [{ liderId: usuarioId }, { miembros: { some: { usuarioId, estado: 'ACTIVO' } } }],
    },
  });
  return total > 0;
}
