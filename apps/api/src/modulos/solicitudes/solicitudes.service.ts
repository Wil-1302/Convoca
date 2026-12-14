import {
  ESCUELA,
  ESTADOS_EDITABLES,
  apellidosDelPadron,
  construirEsquemaDatos,
  miniPasos,
  type Campo,
  type EstadoSolicitud,
  type RolUsuario,
} from '@convoca/compartido';
import type { ContextoDe } from '../../dominio/solicitudes/maquina-estados.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { enlaceWeb, enviarCorreo } from '../../lib/correo.js';
import { prisma, transaccion, type ClienteTransaccion } from '../../lib/prisma.js';
import type { UsuarioAutenticado } from '../auth/auth.schema.js';
import { fechaDeColumna, fechaLima } from '../../dominio/tiempo-lima.js';
import { esAprobadorDeSolicitud, firmaLaCadena, rolesVigentesDe } from '../auth/auth.service.js';
import {
  aTipoPublico,
  selectTipoTramite,
  type FilaTipoTramite,
} from '../tipos-tramite/tipos-tramite.service.js';
import {
  cursorSolicitudesSchema,
  type AgregarParticipante,
  type BuscarEstudiantesQuery,
  type CrearSolicitud,
  type CursorSolicitudes,
  type DetalleSolicitud,
  type EditarSolicitud,
  type EstudianteBuscado,
  type ListarMisSolicitudesQuery,
  type PaginaSolicitudes,
  type ParticipanteSolicitud,
  type SolicitudResumen,
} from './solicitudes.schema.js';

/**
 * Solicitudes: crear, editar, borrar, listar y gestionar participantes. Enviar y la cadena
 * de aprobacion viven en modulos/aprobaciones, que usa cargarParaEditar() y
 * contextoDeEnvio() de aqui.
 *
 * Permisos: el detalle lo ven el solicitante, los participantes, DIRECTOR, quien debe
 * firmar el paso actual y, una vez enviada, quien firma algun paso de su cadena; para el
 * resto la solicitud no existe (404). Editar, borrar y gestionar participantes es solo del
 * solicitante (403 si la ve pero no es suya) y solo en BORRADOR u OBSERVADA (409).
 */

const ROLES_DOCENTE_RESPONSABLE: readonly RolUsuario[] = ['DOCENTE', 'TUTOR'];
const persona = { select: { id: true, nombres: true, apellidos: true } } as const;

const noEncontrada = (): AppError => AppError.noEncontrado('Solicitud no encontrada');
const noEditable = (estado: EstadoSolicitud, accion: string): AppError =>
  new AppError(409, 'ESTADO_NO_EDITABLE', `No se puede ${accion} una solicitud ${estado}`);

// ---------------------------------------------------------------------------
// Codigo correlativo
// ---------------------------------------------------------------------------

function anioEnLima(): number {
  return Number(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric' }).format(
      new Date(),
    ),
  );
}

/**
 * TIPO-ANIO-000001, correlativo por tipo y anio. El INSERT ... ON CONFLICT DO UPDATE
 * bloquea la fila del contador hasta el fin de la transaccion: dos creaciones a la vez
 * nunca reciben el mismo numero (sin SELECT MAX). Si la transaccion falla, el numero no
 * se consume; si la solicitud se borra despues, su numero no se reusa.
 */
async function siguienteCodigo(
  tx: ClienteTransaccion,
  tipo: { id: number; codigo: string },
): Promise<string> {
  const anio = anioEnLima();
  const [fila] = await tx.$queryRaw<{ ultimo: number }[]>`
    INSERT INTO correlativos_solicitud (tipo_tramite_id, anio, ultimo)
    VALUES (${tipo.id}, ${anio}, 1)
    ON CONFLICT (tipo_tramite_id, anio)
    DO UPDATE SET ultimo = correlativos_solicitud.ultimo + 1
    RETURNING ultimo`;
  if (!fila) throw new Error('No se pudo obtener el correlativo');
  return `${tipo.codigo}-${anio}-${String(fila.ultimo).padStart(6, '0')}`;
}

// ---------------------------------------------------------------------------
// Reglas de los datos de una solicitud
// ---------------------------------------------------------------------------

interface DatosSolicitud {
  eventoId: number | null;
  docenteResponsableId: number | null;
  montoSolicitado: number | null;
  /** "AAAA-MM-DD" o null. */
  fechaSalida: string | null;
  fechaRetorno: string | null;
  datos: Record<string, unknown>;
}

/** Columnas DATE desde "AAAA-MM-DD" (Prisma las quiere como Date a medianoche UTC). */
function aColumnas({ fechaSalida, fechaRetorno, datos, ...resto }: DatosSolicitud) {
  const dia = (valor: string | null): Date | null =>
    valor === null ? null : new Date(`${valor}T00:00:00Z`);
  return {
    ...resto,
    fechaSalida: dia(fechaSalida),
    fechaRetorno: dia(fechaRetorno),
    datos: datos as Prisma.InputJsonObject,
  };
}

const comoObjeto = (valor: unknown): Record<string, unknown> =>
  valor !== null && typeof valor === 'object' && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)
    : {};

/** PATCH de datos: mezcla con lo guardado; null o "" borran el campo. */
function mezclarDatos(
  actuales: Record<string, unknown>,
  cambios: Record<string, unknown>,
): Record<string, unknown> {
  const borrados = new Set(
    Object.entries(cambios)
      .filter(([, valor]) => valor === null || valor === '')
      .map(([clave]) => clave),
  );
  return Object.fromEntries(
    Object.entries({ ...actuales, ...cambios }).filter(([clave]) => !borrados.has(clave)),
  );
}

function camposDe(tipo: FilaTipoTramite): Campo[] {
  return aTipoPublico(tipo).esquemaCampos;
}

/**
 * Reglas que valen ya en BORRADOR. `cambiados` limita algunas revisiones a lo que se
 * esta modificando (un evento que ya estaba vinculado no se vuelve a exigir VERIFICADO).
 */
async function validarDatos(
  tx: ClienteTransaccion,
  tipo: FilaTipoTramite,
  valores: DatosSolicitud,
  cambiados: Set<keyof DatosSolicitud>,
  solicitudId: number | null,
): Promise<void> {
  if (tipo.requiereEvento && valores.eventoId === null) {
    throw AppError.solicitudInvalida(`El tramite ${tipo.codigo} requiere un evento`);
  }
  if (valores.eventoId !== null && cambiados.has('eventoId')) {
    const evento = await tx.evento.findUnique({
      where: { id: valores.eventoId },
      select: { estado: true, tipo: true },
    });
    if (!evento) throw new AppError(400, 'EVENTO_INVALIDO', 'El evento no existe');
    if (!tipo.tiposEvento.includes(evento.tipo)) {
      throw new AppError(
        400,
        'EVENTO_NO_APLICA',
        `El tramite ${tipo.codigo} no se pide para un evento de ese tipo`,
      );
    }
    if (evento.estado !== 'VERIFICADO') {
      throw new AppError(409, 'EVENTO_NO_VERIFICADO', 'El evento todavia no esta verificado');
    }
  }

  if (!tipo.pideFechas && (valores.fechaSalida !== null || valores.fechaRetorno !== null)) {
    throw new AppError(400, 'FECHAS_NO_PERMITIDAS', `El tramite ${tipo.codigo} no pide fechas`);
  }
  if (
    valores.fechaSalida !== null &&
    valores.fechaRetorno !== null &&
    valores.fechaRetorno < valores.fechaSalida
  ) {
    throw new AppError(400, 'FECHAS_INVALIDAS', 'La fecha de retorno es anterior a la de salida');
  }

  // Mayor que cero lo garantiza el esquema zod de entrada.
  if (!tipo.permiteMonto && valores.montoSolicitado !== null) {
    throw new AppError(400, 'MONTO_NO_PERMITIDO', `El tramite ${tipo.codigo} no admite monto`);
  }

  if (valores.docenteResponsableId !== null && cambiados.has('docenteResponsableId')) {
    const roles = await rolesVigentesDe(valores.docenteResponsableId, tx);
    if (!roles.some((rol) => ROLES_DOCENTE_RESPONSABLE.includes(rol))) {
      throw new AppError(
        400,
        'DOCENTE_RESPONSABLE_SIN_ROL',
        'El docente responsable debe tener rol DOCENTE o TUTOR vigente',
      );
    }
  }

  if (cambiados.has('datos')) {
    const campos = camposDe(tipo);
    // En borrador el formulario puede estar incompleto; al enviar se exige completo.
    const resultado = construirEsquemaDatos(campos, { parcial: true }).safeParse(valores.datos);
    if (!resultado.success) {
      throw new AppError(
        400,
        'DATOS_INVALIDOS',
        'El formulario tiene datos invalidos',
        resultado.error.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message })),
      );
    }
    // Un campo archivo apunta a un documento de ESTA solicitud.
    const archivos = campos
      .filter((c) => c.tipo === 'archivo')
      .map((c) => valores.datos[c.clave])
      .filter((v): v is number => typeof v === 'number');
    if (archivos.length > 0) {
      const propios =
        solicitudId === null
          ? 0
          : await tx.documento.count({ where: { id: { in: archivos }, solicitudId } });
      if (propios !== new Set(archivos).size) {
        throw new AppError(
          400,
          'ARCHIVO_INVALIDO',
          'Uno de los archivos no es de este trámite: vuelve a subirlo.',
        );
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------

/** Un participante, con cuenta o solo en el padron. */
const selectParticipante = {
  id: true,
  usuarioId: true,
  padronId: true,
  rol: true,
  confirmado: true,
  usuario: { select: { nombres: true, apellidos: true, codigoAlumno: true } },
  padron: { select: { nombres: true, apellidoPaterno: true, apellidoMaterno: true } },
} satisfies Prisma.ParticipanteSelect;

type FilaParticipante = Prisma.ParticipanteGetPayload<{ select: typeof selectParticipante }>;

/** El nombre sale de la cuenta si la tiene; si no, del padron (el CHECK asegura uno). */
function aParticipante({ usuario, padron, ...fila }: FilaParticipante): ParticipanteSolicitud {
  return {
    ...fila,
    nombres: usuario?.nombres ?? padron?.nombres ?? '',
    apellidos: usuario?.apellidos ?? (padron ? apellidosDelPadron(padron) : ''),
    codigoAlumno: usuario?.codigoAlumno ?? null,
  };
}

const selectDetalle = {
  id: true,
  codigo: true,
  estado: true,
  pasoActual: true,
  pasoIniciadoEn: true,
  fechaSalida: true,
  fechaRetorno: true,
  datos: true,
  montoSolicitado: true,
  montoAprobado: true,
  enviadaEn: true,
  cerradaEn: true,
  creadaEn: true,
  actualizadaEn: true,
  solicitanteId: true,
  tipoTramite: { select: selectTipoTramite },
  evento: { select: { id: true, titulo: true, fechaInicio: true, fechaFin: true } },
  solicitante: persona,
  docenteResponsable: persona,
  participantes: { orderBy: [{ rol: 'asc' }, { id: 'asc' }], select: selectParticipante },
  aprobaciones: {
    orderBy: { id: 'asc' },
    select: {
      paso: true,
      decision: true,
      comentario: true,
      firmadaEn: true,
      aprobador: persona,
      camposObservados: true,
      montoAprobado: true,
    },
  },
  reenvios: { orderBy: { id: 'asc' }, select: { paso: true, reenviadaEn: true } },
  documentos: {
    orderBy: { id: 'asc' },
    select: {
      id: true,
      tipo: true,
      plantillaId: true,
      generadoEn: true,
      nombreArchivo: true,
      tipoMime: true,
      tamanoBytes: true,
    },
  },
} satisfies Prisma.SolicitudSelect;

type FilaDetalle = Prisma.SolicitudGetPayload<{ select: typeof selectDetalle }>;

const decimal = (valor: Prisma.Decimal | null): string | null => valor?.toFixed(2) ?? null;

function aDetalle(fila: FilaDetalle): DetalleSolicitud {
  const { solicitanteId: _s, tipoTramite, aprobaciones, datos, participantes, ...resto } = fila;
  return {
    ...resto,
    participantes: participantes.map(aParticipante),
    fechaSalida: fila.fechaSalida && fechaDeColumna(fila.fechaSalida),
    fechaRetorno: fila.fechaRetorno && fechaDeColumna(fila.fechaRetorno),
    datos: comoObjeto(datos),
    montoSolicitado: decimal(fila.montoSolicitado),
    montoAprobado: decimal(fila.montoAprobado),
    tipo: aTipoPublico(tipoTramite),
    firmas: aprobaciones.map((a) => ({
      ...a,
      camposObservados: a.camposObservados,
      montoAprobado: decimal(a.montoAprobado),
    })),
  };
}

async function puedeVer(
  fila: { id: number; solicitanteId: number; participantes: { usuarioId: number | null }[] },
  usuario: UsuarioAutenticado,
): Promise<boolean> {
  if (fila.solicitanteId === usuario.id) return true;
  if (fila.participantes.some((p) => p.usuarioId === usuario.id)) return true;
  if (usuario.roles.includes('DIRECTOR')) return true;
  return (
    (await esAprobadorDeSolicitud(usuario, fila.id)) || (await firmaLaCadena(usuario, fila.id))
  );
}

/** Para otros modulos que deben responder 404 a quien no ve la solicitud. */
export async function puedeVerSolicitud(id: number, usuario: UsuarioAutenticado): Promise<boolean> {
  const fila = await prisma.solicitud.findUnique({
    where: { id },
    select: { id: true, solicitanteId: true, participantes: { select: { usuarioId: true } } },
  });
  return fila !== null && (await puedeVer(fila, usuario));
}

export async function obtenerDetalle(
  id: number,
  usuario: UsuarioAutenticado,
): Promise<DetalleSolicitud> {
  const fila = await prisma.solicitud.findUnique({ where: { id }, select: selectDetalle });
  if (!fila || !(await puedeVer(fila, usuario))) throw noEncontrada();
  return aDetalle(fila);
}

function codificarCursor(cursor: CursorSolicitudes): string {
  return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

function decodificarCursor(texto: string): CursorSolicitudes {
  try {
    return cursorSolicitudesSchema.parse(
      JSON.parse(Buffer.from(texto, 'base64url').toString('utf8')),
    );
  } catch {
    throw new AppError(400, 'CURSOR_INVALIDO', 'El cursor no es valido');
  }
}

/** Las solicitudes donde el usuario es solicitante o participante, de la mas nueva. */
export async function listarMias(
  consulta: ListarMisSolicitudesQuery,
  usuario: UsuarioAutenticado,
): Promise<PaginaSolicitudes> {
  const condiciones: Prisma.SolicitudWhereInput[] = [
    {
      OR: [{ solicitanteId: usuario.id }, { participantes: { some: { usuarioId: usuario.id } } }],
    },
  ];
  if (consulta.estado) condiciones.push({ estado: consulta.estado });
  if (consulta.tipo) condiciones.push({ tipoTramite: { codigo: consulta.tipo.toUpperCase() } });
  if (consulta.cursor) {
    const { v, id } = decodificarCursor(consulta.cursor);
    const fecha = new Date(v);
    condiciones.push({
      OR: [{ creadaEn: { lt: fecha } }, { creadaEn: fecha, id: { lt: id } }],
    });
  }

  const filas = await prisma.solicitud.findMany({
    where: { AND: condiciones },
    orderBy: [{ creadaEn: 'desc' }, { id: 'desc' }],
    take: consulta.limite + 1,
    select: {
      id: true,
      codigo: true,
      estado: true,
      pasoActual: true,
      solicitanteId: true,
      montoSolicitado: true,
      creadaEn: true,
      actualizadaEn: true,
      tipoTramite: {
        select: {
          codigo: true,
          nombre: true,
          pasos: { select: { orden: true, rolAprobador: true } },
        },
      },
      evento: { select: { id: true, titulo: true } },
      aprobaciones: { orderBy: { id: 'asc' }, select: { paso: true, decision: true } },
    },
  });

  const pagina = filas.slice(0, consulta.limite);
  const ultimo = pagina.at(-1);
  const solicitudes: SolicitudResumen[] = pagina.map(
    ({
      solicitanteId,
      tipoTramite: { pasos, ...tipo },
      montoSolicitado,
      aprobaciones,
      ...fila
    }) => ({
      ...fila,
      pasoRol: pasos.find((p) => p.orden === fila.pasoActual)?.rolAprobador ?? null,
      tipo,
      montoSolicitado: decimal(montoSolicitado),
      miRol: solicitanteId === usuario.id ? 'SOLICITANTE' : 'PARTICIPANTE',
      pasos: miniPasos({ estado: fila.estado, pasoActual: fila.pasoActual, pasos, aprobaciones }),
    }),
  );
  return {
    solicitudes,
    siguienteCursor:
      filas.length > consulta.limite && ultimo
        ? codificarCursor({ v: ultimo.creadaEn.toISOString(), id: ultimo.id })
        : null,
  };
}

// ---------------------------------------------------------------------------
// Escritura
// ---------------------------------------------------------------------------

export async function crearSolicitud(
  entrada: CrearSolicitud,
  usuario: UsuarioAutenticado,
): Promise<DetalleSolicitud> {
  const { id } = await transaccion(async (tx) => {
    const tipo = await tx.tipoTramite.findFirst({
      where: { codigo: entrada.tipo.toUpperCase(), activo: true },
      select: selectTipoTramite,
    });
    if (!tipo) throw new AppError(400, 'TIPO_INVALIDO', 'El tipo de tramite no existe');

    const valores: DatosSolicitud = {
      eventoId: entrada.eventoId ?? null,
      docenteResponsableId: entrada.docenteResponsableId ?? null,
      montoSolicitado: entrada.montoSolicitado ?? null,
      fechaSalida: entrada.fechaSalida ?? null,
      fechaRetorno: entrada.fechaRetorno ?? null,
      datos: entrada.datos,
    };
    await validarDatos(
      tx,
      tipo,
      valores,
      new Set([
        'eventoId',
        'docenteResponsableId',
        'montoSolicitado',
        'fechaSalida',
        'fechaRetorno',
        'datos',
      ]),
      null,
    );

    return tx.solicitud.create({
      data: {
        codigo: await siguienteCodigo(tx, tipo),
        tipoTramiteId: tipo.id,
        solicitanteId: usuario.id,
        ...aColumnas(valores),
        estado: 'BORRADOR',
        // Todo tramite tiene al solicitante como participante LIDER, aun si es individual.
        participantes: { create: { usuarioId: usuario.id, rol: 'LIDER', confirmado: true } },
      },
      select: { id: true },
    });
  });
  return obtenerDetalle(id, usuario);
}

/**
 * Carga para escribir: 404 si no la ve, 403 si no es suya, 409 si no es editable. Bloquea
 * la fila hasta el fin de la transaccion: dos escrituras a la vez sobre la misma solicitud
 * se ordenan en vez de pisarse.
 */
export async function cargarParaEditar(
  tx: ClienteTransaccion,
  id: number,
  usuario: UsuarioAutenticado,
  accion: string,
  estados: readonly EstadoSolicitud[] = ESTADOS_EDITABLES,
) {
  await tx.$queryRaw`SELECT 1 FROM solicitudes WHERE id = ${id} FOR UPDATE`;
  const fila = await tx.solicitud.findUnique({
    where: { id },
    select: {
      id: true,
      estado: true,
      solicitanteId: true,
      eventoId: true,
      docenteResponsableId: true,
      montoSolicitado: true,
      fechaSalida: true,
      fechaRetorno: true,
      pasoActual: true,
      codigo: true,
      datos: true,
      tipoTramite: { select: selectTipoTramite },
      participantes: { select: { usuarioId: true } },
    },
  });
  if (!fila || !(await puedeVer(fila, usuario))) throw noEncontrada();
  if (fila.solicitanteId !== usuario.id) {
    throw AppError.prohibido('Solo el solicitante puede modificar la solicitud');
  }
  if (!estados.includes(fila.estado)) throw noEditable(fila.estado, accion);
  return fila;
}

export async function editarSolicitud(
  id: number,
  cambios: EditarSolicitud,
  usuario: UsuarioAutenticado,
): Promise<DetalleSolicitud> {
  await transaccion(async (tx) => {
    const actual = await cargarParaEditar(tx, id, usuario, 'editar');
    const fechaActual = (valor: Date | null): string | null => valor && fechaDeColumna(valor);
    const valores: DatosSolicitud = {
      eventoId: cambios.eventoId === undefined ? actual.eventoId : cambios.eventoId,
      docenteResponsableId:
        cambios.docenteResponsableId === undefined
          ? actual.docenteResponsableId
          : cambios.docenteResponsableId,
      montoSolicitado:
        cambios.montoSolicitado === undefined
          ? (actual.montoSolicitado?.toNumber() ?? null)
          : cambios.montoSolicitado,
      fechaSalida:
        cambios.fechaSalida === undefined ? fechaActual(actual.fechaSalida) : cambios.fechaSalida,
      fechaRetorno:
        cambios.fechaRetorno === undefined
          ? fechaActual(actual.fechaRetorno)
          : cambios.fechaRetorno,
      datos: cambios.datos
        ? mezclarDatos(comoObjeto(actual.datos), cambios.datos)
        : comoObjeto(actual.datos),
    };
    const cambiados = new Set(
      (Object.keys(cambios) as (keyof DatosSolicitud)[]).filter((k) => cambios[k] !== undefined),
    );
    await validarDatos(tx, actual.tipoTramite, valores, cambiados, id);

    await tx.solicitud.update({ where: { id }, data: aColumnas(valores) });
  });
  return obtenerDetalle(id, usuario);
}

/** Solo en BORRADOR. Se llevan sus participantes y documentos adjuntos. */
export async function eliminarSolicitud(
  id: number,
  usuario: UsuarioAutenticado,
): Promise<{ id: number; eliminada: true }> {
  await transaccion(async (tx) => {
    await cargarParaEditar(tx, id, usuario, 'borrar', ['BORRADOR']);
    // Los archivos en MinIO de esos documentos los limpiara el modulo de documentos.
    await tx.documento.deleteMany({ where: { solicitudId: id } });
    await tx.solicitud.delete({ where: { id } });
  });
  return { id, eliminada: true };
}

// ---------------------------------------------------------------------------
// Participantes
// ---------------------------------------------------------------------------

async function participantesDe(
  tx: ClienteTransaccion,
  solicitudId: number,
): Promise<ParticipanteSolicitud[]> {
  const filas = await tx.participante.findMany({
    where: { solicitudId },
    orderBy: [{ rol: 'asc' }, { id: 'asc' }],
    select: selectParticipante,
  });
  return filas.map(aParticipante);
}

const yaParticipa = (): AppError =>
  new AppError(409, 'YA_PARTICIPA', 'Esa persona ya figura en la solicitud');

/** Rol vigente que pide cada rol de participante. */
async function exigirRolCompatible(
  tx: ClienteTransaccion,
  usuarioId: number,
  rol: AgregarParticipante['rol'],
): Promise<void> {
  const roles = await rolesVigentesDe(usuarioId, tx);
  const compatible =
    rol === 'INTEGRANTE'
      ? roles.includes('ESTUDIANTE')
      : roles.some((r) => ROLES_DOCENTE_RESPONSABLE.includes(r));
  if (!compatible) {
    throw new AppError(
      400,
      'ROL_INCOMPATIBLE',
      rol === 'INTEGRANTE'
        ? 'Un integrante debe ser estudiante'
        : 'Un docente acompanante debe tener rol DOCENTE o TUTOR',
    );
  }
}

/** A quien se agrega, ya resuelto: su cuenta (si la tiene) y su fila del padron (si viene de ahi). */
interface Destino {
  usuarioId: number | null;
  padronId: number | null;
  /** Para el correo a quien todavia no tiene cuenta. */
  sinCuenta: { correo: string; nombres: string } | null;
}

async function resolverDestino(
  tx: ClienteTransaccion,
  { usuarioId, padronId, rol }: AgregarParticipante,
): Promise<Destino> {
  if (padronId !== undefined) {
    const fila = await tx.padronEstudiante.findUnique({
      where: { id: padronId },
      select: { estado: true, usuarioId: true, correo: true, nombres: true, tipo: true },
    });
    // Integrantes de un tramite: solo estudiantes del padron (un docente va como cuenta).
    if (!fila || fila.estado === 'RETIRADO' || fila.tipo !== 'ESTUDIANTE') {
      throw new AppError(400, 'PADRON_INVALIDO', 'Esa persona no esta en el padron vigente');
    }
    if (rol !== 'INTEGRANTE') {
      throw new AppError(400, 'ROL_INCOMPATIBLE', 'Desde el padron solo se agregan integrantes');
    }
    if (fila.usuarioId !== null) {
      // Ya creo su cuenta: va como cualquier cuenta, con su fila del padron.
      return { ...(await resolverCuenta(tx, fila.usuarioId, rol)), padronId };
    }
    return {
      usuarioId: null,
      padronId,
      sinCuenta: { correo: fila.correo, nombres: fila.nombres },
    };
  }
  if (usuarioId === undefined) throw AppError.solicitudInvalida('Indica a quien agregar');
  return resolverCuenta(tx, usuarioId, rol);
}

async function resolverCuenta(
  tx: ClienteTransaccion,
  usuarioId: number,
  rol: AgregarParticipante['rol'],
): Promise<Destino> {
  const destino = await tx.usuario.findUnique({
    where: { id: usuarioId },
    select: { activo: true, padron: { select: { id: true } } },
  });
  if (!destino?.activo) {
    throw new AppError(400, 'USUARIO_INVALIDO', 'El usuario no existe o esta desactivado');
  }
  await exigirRolCompatible(tx, usuarioId, rol);
  return { usuarioId, padronId: destino.padron?.id ?? null, sinCuenta: null };
}

/**
 * Agrega a alguien: una cuenta o una fila del padron. A quien no tiene cuenta le llega un
 * correo para crearla; cuando la crea, ya ve la solicitud (completarRegistro le pone su
 * usuario_id). El correo sale despues de confirmar: si falla, la persona igual queda agregada.
 */
export async function agregarParticipante(
  id: number,
  entrada: AgregarParticipante,
  usuario: UsuarioAutenticado,
): Promise<ParticipanteSolicitud[]> {
  const { participantes, aviso } = await transaccion(async (tx) => {
    const solicitud = await cargarParaEditar(tx, id, usuario, 'cambiar participantes de');
    if (!solicitud.tipoTramite.esGrupal) {
      throw new AppError(409, 'TRAMITE_INDIVIDUAL', 'Este tramite no admite mas participantes');
    }
    if (entrada.usuarioId === solicitud.solicitanteId) throw yaParticipa();
    const destino = await resolverDestino(tx, entrada);
    if (destino.usuarioId === solicitud.solicitanteId) throw yaParticipa();

    const repetido = await tx.participante.findFirst({
      where: {
        solicitudId: id,
        OR: [
          ...(destino.usuarioId === null ? [] : [{ usuarioId: destino.usuarioId }]),
          ...(destino.padronId === null ? [] : [{ padronId: destino.padronId }]),
        ],
      },
      select: { id: true },
    });
    if (repetido) throw yaParticipa();
    try {
      await tx.participante.create({
        data: {
          solicitudId: id,
          usuarioId: destino.usuarioId,
          padronId: destino.padronId,
          rol: entrada.rol,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw yaParticipa();
      }
      throw error;
    }
    const quien = await tx.usuario.findUniqueOrThrow({
      where: { id: usuario.id },
      select: { nombres: true, apellidos: true },
    });
    const aviso = destino.sinCuenta && {
      ...destino.sinCuenta,
      tramite: solicitud.tipoTramite.nombre,
      codigo: solicitud.codigo,
      quien: `${quien.nombres} ${quien.apellidos}`,
    };
    return { participantes: await participantesDe(tx, id), aviso };
  });

  if (aviso) {
    try {
      await enviarCorreo({
        para: aviso.correo,
        asunto: `Te agregaron a un trámite en Convoca`,
        texto: [
          `Hola, ${aviso.nombres}:`,
          '',
          `Te agregaron al trámite de ${aviso.tramite} (${aviso.codigo}) en Convoca; crea tu`,
          'cuenta para seguirlo.',
          '',
          `La armó ${aviso.quien}. Crea tu cuenta con este correo (${aviso.correo}): apenas`,
          'la crees, el trámite aparece en tus trámites.',
          '',
          `Convoca · ${ESCUELA.corto}`,
        ].join('\n'),
        boton: { texto: 'Crear mi cuenta', url: enlaceWeb('/registro', { correo: aviso.correo }) },
      });
    } catch (error) {
      // Ya quedo agregada: el correo es un aviso, no una condicion.
      if (!(error instanceof AppError && error.codigo === 'CORREO_NO_ENVIADO')) throw error;
    }
  }
  return participantes;
}

export async function quitarParticipante(
  id: number,
  participanteId: number,
  usuario: UsuarioAutenticado,
): Promise<ParticipanteSolicitud[]> {
  return transaccion(async (tx) => {
    const solicitud = await cargarParaEditar(tx, id, usuario, 'cambiar participantes de');
    const fila = await tx.participante.findFirst({
      where: { id: participanteId, solicitudId: id },
      select: { usuarioId: true },
    });
    if (!fila) throw AppError.noEncontrado('Esa persona no figura en la solicitud');
    if (fila.usuarioId === solicitud.solicitanteId) {
      throw new AppError(409, 'NO_PUEDE_QUITARSE', 'El solicitante no puede quitarse a si mismo');
    }
    await tx.participante.delete({ where: { id: participanteId } });
    return participantesDe(tx, id);
  });
}

/**
 * Estudiantes para agregar a una solicitud: el padron vigente (con cuenta o sin ella) y las
 * cuentas de estudiante que no vienen del padron. Busca por cada palabra en nombres y
 * apellidos (y por codigo de alumno en las cuentas). Sin correos: solo lo que hace falta
 * para reconocer a la persona.
 */
export async function buscarEstudiantes(
  { q }: BuscarEstudiantesQuery,
  limite = 12,
): Promise<EstudianteBuscado[]> {
  const palabras = q.split(/\s+/).filter(Boolean);
  const enPadron: Prisma.PadronEstudianteWhereInput[] = palabras.map((palabra) => ({
    OR: [
      { nombres: { contains: palabra, mode: 'insensitive' } },
      { apellidoPaterno: { contains: palabra, mode: 'insensitive' } },
      { apellidoMaterno: { contains: palabra, mode: 'insensitive' } },
      { usuario: { codigoAlumno: { startsWith: palabra, mode: 'insensitive' } } },
    ],
  }));
  const enCuentas: Prisma.UsuarioWhereInput[] = palabras.map((palabra) => ({
    OR: [
      { nombres: { contains: palabra, mode: 'insensitive' } },
      { apellidos: { contains: palabra, mode: 'insensitive' } },
      { codigoAlumno: { startsWith: palabra, mode: 'insensitive' } },
    ],
  }));
  const hoy = new Date(`${fechaLima(new Date())}T00:00:00Z`);
  const [padron, cuentas] = await Promise.all([
    prisma.padronEstudiante.findMany({
      where: { AND: [{ estado: { not: 'RETIRADO' }, tipo: 'ESTUDIANTE' }, ...enPadron] },
      orderBy: [{ apellidoPaterno: 'asc' }, { apellidoMaterno: 'asc' }, { nombres: 'asc' }],
      take: limite,
      select: {
        id: true,
        nombres: true,
        apellidoPaterno: true,
        apellidoMaterno: true,
        anioIngreso: true,
        usuario: { select: { id: true, codigoAlumno: true, activo: true } },
      },
    }),
    prisma.usuario.findMany({
      where: {
        AND: [
          { activo: true, padron: { is: null } },
          {
            roles: {
              some: {
                rol: 'ESTUDIANTE',
                vigenteDesde: { lte: hoy },
                OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: hoy } }],
              },
            },
          },
          ...enCuentas,
        ],
      },
      orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }],
      take: limite,
      select: { id: true, nombres: true, apellidos: true, codigoAlumno: true },
    }),
  ]);
  const resultados: EstudianteBuscado[] = [
    ...padron
      .filter((f) => f.usuario === null || f.usuario.activo)
      .map((f) => ({
        usuarioId: f.usuario?.id ?? null,
        padronId: f.id,
        nombres: f.nombres,
        apellidos: apellidosDelPadron(f),
        codigoAlumno: f.usuario?.codigoAlumno ?? null,
        anioIngreso: f.anioIngreso,
      })),
    ...cuentas.map((u) => ({
      usuarioId: u.id,
      padronId: null,
      nombres: u.nombres,
      apellidos: u.apellidos,
      codigoAlumno: u.codigoAlumno,
      anioIngreso: null,
    })),
  ];
  return resultados
    .sort(
      (a, b) =>
        a.apellidos.localeCompare(b.apellidos, 'es') || a.nombres.localeCompare(b.nombres, 'es'),
    )
    .slice(0, limite);
}

// ---------------------------------------------------------------------------
// Para la maquina de estados
// ---------------------------------------------------------------------------

/**
 * Arma, desde la base, lo que la maquina necesita para decidir `enviar` (y para validar
 * un reenvio). Lo usan modulos/aprobaciones y el test que comprueba que la semilla es
 * alcanzable.
 * "Se pidio apoyo" = el tramite admite monto: hoy solo APOYO_ECONOMICO, que existe
 * para eso.
 */
export async function contextoDeEnvio(
  solicitudId: number,
  cliente: ClienteTransaccion | typeof prisma = prisma,
): Promise<ContextoDe<'enviar'>> {
  const fila = await cliente.solicitud.findUnique({
    where: { id: solicitudId },
    select: {
      datos: true,
      docenteResponsableId: true,
      montoSolicitado: true,
      fechaSalida: true,
      fechaRetorno: true,
      tipoTramite: { select: selectTipoTramite },
      _count: { select: { participantes: true } },
    },
  });
  if (!fila) throw noEncontrada();
  const tipo = aTipoPublico(fila.tipoTramite);
  return {
    tramite: {
      esquemaCampos: tipo.esquemaCampos,
      esGrupal: tipo.esGrupal,
      permiteMonto: tipo.permiteMonto,
      pideFechas: tipo.pideFechas,
      pasos: tipo.pasos,
    },
    datos: fila.datos,
    fechaSalida: fila.fechaSalida && fechaDeColumna(fila.fechaSalida),
    fechaRetorno: fila.fechaRetorno && fechaDeColumna(fila.fechaRetorno),
    docenteResponsable:
      fila.docenteResponsableId === null
        ? null
        : {
            id: fila.docenteResponsableId,
            roles: await rolesVigentesDe(fila.docenteResponsableId, cliente),
          },
    participantes: fila._count.participantes,
    solicitaApoyo: tipo.permiteMonto,
    montoSolicitado: fila.montoSolicitado?.toNumber() ?? null,
  };
}
