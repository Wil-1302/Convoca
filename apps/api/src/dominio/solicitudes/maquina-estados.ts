/**
 * Maquina de estados de una solicitud. Modulo PURO: sin Prisma, sin red y sin reloj
 * propio (la fecha entra por el contexto). Decide si una accion procede y cual es la
 * situacion siguiente; el servicio de solicitudes es quien persiste el resultado (la
 * fila nueva en aprobaciones, el estado y el paso en solicitudes).
 *
 *   BORRADOR    el estudiante la esta armando, solo el la ve
 *   ENVIADA     entregada, cadena creada, nadie ha firmado todavia
 *   EN_REVISION al menos un nivel ya firmo y avanza por los que faltan
 *   OBSERVADA   un aprobador la devolvio con comentario
 *   RECHAZADA   terminal
 *   APROBADA    firmaron todos los niveles obligatorios
 *   EN_CURSO    llego la fecha de inicio del evento o actividad
 *   CERRADA     terminal, con reporte entregado
 *
 * Quien puede ejecutar cada accion (dueno, aprobador del paso) no se decide aqui: eso
 * es de middleware/rbac.ts.
 */
import {
  EstadoSolicitud,
  construirEsquemaDatos,
  type Campo,
  type RolUsuario,
} from '@convoca/compartido';
import { AppError } from '../../lib/app-error.js';

export const ESTADOS = Object.values(EstadoSolicitud);
export const ACCIONES = [
  'enviar',
  'aprobar',
  'observar',
  'reenviar',
  'rechazar',
  'iniciar',
  'cerrar',
] as const;
export type Accion = (typeof ACCIONES)[number];

/**
 * Lo que la maquina necesita saber de la solicitud.
 *   pasoActual  orden del nivel pendiente de firma; en OBSERVADA, el nivel que observo;
 *               null si no hay nivel pendiente (BORRADOR, RECHAZADA, APROBADA en adelante).
 *   firmas      ordenes de los niveles que ya aprobaron, en orden.
 */
export interface Situacion {
  estado: EstadoSolicitud;
  pasoActual: number | null;
  firmas: number[];
}

export interface PasoCadena {
  orden: number;
  rolAprobador: RolUsuario;
  obligatorio: boolean;
}

/** Lo que cada accion necesita, ademas de la situacion. */
export interface Contextos {
  enviar: {
    tramite: {
      esquemaCampos: Campo[];
      esGrupal: boolean;
      permiteMonto: boolean;
      pasos: PasoCadena[];
    };
    /** Respuestas al formulario (solicitudes.datos). */
    datos: unknown;
    /** Con sus roles vigentes hoy; null si no se eligio. */
    docenteResponsable: { id: number; roles: RolUsuario[] } | null;
    /** Filas en participantes, incluido el responsable. */
    participantes: number;
    /** El estudiante marco que pide apoyo economico. */
    solicitaApoyo: boolean;
    montoSolicitado: number | null;
  };
  aprobar: { pasos: PasoCadena[] };
  observar: { comentario: string };
  reenviar: Record<string, never>;
  rechazar: { comentario: string };
  iniciar: { ahora: Date; fechaInicio: Date };
  cerrar: { reporteEntregado: boolean };
}
export type ContextoDe<A extends Accion> = Contextos[A];

/** Que acciones admite cada estado. Lo que no esta aqui no es una transicion. */
const PERMITIDAS: Record<EstadoSolicitud, readonly Accion[]> = {
  BORRADOR: ['enviar'],
  ENVIADA: ['aprobar', 'observar', 'rechazar'],
  EN_REVISION: ['aprobar', 'observar', 'rechazar'],
  OBSERVADA: ['reenviar'],
  RECHAZADA: [],
  APROBADA: ['iniciar'],
  EN_CURSO: ['cerrar'],
  CERRADA: [],
};

const TERMINALES: readonly EstadoSolicitud[] = ['RECHAZADA', 'CERRADA'];

/** Roles con los que se puede ser docente responsable (mismo criterio que rbac). */
const ROLES_DOCENTE_RESPONSABLE: readonly RolUsuario[] = ['DOCENTE', 'TUTOR'];

// --- Errores -------------------------------------------------------------------

const conflicto = (codigo: string, mensaje: string): AppError => new AppError(409, codigo, mensaje);
const invalida = (codigo: string, mensaje: string, detalles?: unknown): AppError =>
  new AppError(400, codigo, mensaje, detalles);

// --- Cadena --------------------------------------------------------------------

/** Ordenes de los niveles obligatorios, ascendentes: los que hay que firmar. */
function niveles(pasos: PasoCadena[]): number[] {
  return pasos
    .filter((p) => p.obligatorio)
    .map((p) => p.orden)
    .sort((a, b) => a - b);
}

function exigirComentario(comentario: string): void {
  if (comentario.trim() === '') {
    throw invalida('COMENTARIO_REQUERIDO', 'Escribe un comentario que explique la decision');
  }
}

function exigirPasoPendiente(actual: Situacion): number {
  if (actual.pasoActual === null) {
    throw conflicto('ESTADO_INCONSISTENTE', `La solicitud ${actual.estado} no tiene paso actual`);
  }
  return actual.pasoActual;
}

// --- Acciones ------------------------------------------------------------------

function enviar(contexto: ContextoDe<'enviar'>): Situacion {
  const { tramite, datos, docenteResponsable, participantes, solicitaApoyo, montoSolicitado } =
    contexto;

  const resultado = construirEsquemaDatos(tramite.esquemaCampos).safeParse(datos);
  if (!resultado.success) {
    throw invalida(
      'DATOS_INVALIDOS',
      'El formulario tiene datos faltantes o invalidos',
      resultado.error.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message })),
    );
  }

  // Los pasos TUTOR y DOCENTE los firma el docente responsable. Excepcion futura: en
  // la justificacion de inasistencia el docente saldra del curso de la clase perdida,
  // no de una eleccion del estudiante.
  const necesitaDocente = tramite.pasos.some(
    (p) => p.rolAprobador === 'TUTOR' || p.rolAprobador === 'DOCENTE',
  );
  if (necesitaDocente) {
    if (!docenteResponsable) {
      throw invalida('DOCENTE_RESPONSABLE_REQUERIDO', 'Elige un docente responsable');
    }
    if (!docenteResponsable.roles.some((rol) => ROLES_DOCENTE_RESPONSABLE.includes(rol))) {
      throw invalida(
        'DOCENTE_RESPONSABLE_SIN_ROL',
        'El docente responsable debe tener rol DOCENTE o TUTOR vigente',
      );
    }
  }

  if (tramite.esGrupal && participantes < 1) {
    throw invalida('PARTICIPANTES_REQUERIDOS', 'Agrega al menos un participante');
  }

  if (tramite.permiteMonto && solicitaApoyo && !(montoSolicitado !== null && montoSolicitado > 0)) {
    throw invalida('MONTO_REQUERIDO', 'Indica el monto del apoyo que solicitas');
  }

  const [primero] = niveles(tramite.pasos);
  if (primero === undefined) {
    throw conflicto('CADENA_VACIA', 'El tipo de tramite no tiene niveles de aprobacion');
  }
  return { estado: 'ENVIADA', pasoActual: primero, firmas: [] };
}

function aprobar(actual: Situacion, { pasos }: ContextoDe<'aprobar'>): Situacion {
  const paso = exigirPasoPendiente(actual);
  const ordenes = niveles(pasos);
  if (!ordenes.includes(paso)) {
    throw conflicto('ESTADO_INCONSISTENTE', `El paso ${paso} no es un nivel de la cadena`);
  }
  const firmas = [...actual.firmas, paso];
  const siguiente = ordenes.find((orden) => orden > paso);
  return siguiente === undefined
    ? { estado: 'APROBADA', pasoActual: null, firmas }
    : { estado: 'EN_REVISION', pasoActual: siguiente, firmas };
}

function observar(actual: Situacion, { comentario }: ContextoDe<'observar'>): Situacion {
  exigirComentario(comentario);
  // pasoActual queda en el nivel que observo: ahi vuelve al reenviar.
  return {
    estado: 'OBSERVADA',
    pasoActual: exigirPasoPendiente(actual),
    firmas: [...actual.firmas],
  };
}

/** Vuelve al nivel que observo, no al primero; las firmas anteriores se conservan. */
function reenviar(actual: Situacion): Situacion {
  const paso = exigirPasoPendiente(actual);
  return {
    estado: actual.firmas.length > 0 ? 'EN_REVISION' : 'ENVIADA',
    pasoActual: paso,
    firmas: [...actual.firmas],
  };
}

function rechazar(actual: Situacion, { comentario }: ContextoDe<'rechazar'>): Situacion {
  exigirComentario(comentario);
  return { estado: 'RECHAZADA', pasoActual: null, firmas: [...actual.firmas] };
}

function iniciar(actual: Situacion, { ahora, fechaInicio }: ContextoDe<'iniciar'>): Situacion {
  if (ahora.getTime() < fechaInicio.getTime()) {
    throw conflicto('ANTES_DE_INICIO', 'Todavia no llega la fecha de inicio');
  }
  return { estado: 'EN_CURSO', pasoActual: null, firmas: [...actual.firmas] };
}

function cerrar(actual: Situacion, { reporteEntregado }: ContextoDe<'cerrar'>): Situacion {
  if (!reporteEntregado) {
    throw conflicto('REPORTE_PENDIENTE', 'Entrega el reporte antes de cerrar la solicitud');
  }
  return { estado: 'CERRADA', pasoActual: null, firmas: [...actual.firmas] };
}

// --- Entrada -------------------------------------------------------------------

/**
 * Aplica `accion` a la situacion `actual` y devuelve la situacion nueva (sin mutar la
 * recibida). Lanza AppError:
 *   409 ESTADO_TERMINAL       desde RECHAZADA o CERRADA, cualquier accion
 *   409 TRANSICION_INVALIDA   la accion no aplica al estado
 *   400 DATOS_INVALIDOS, DOCENTE_RESPONSABLE_REQUERIDO, DOCENTE_RESPONSABLE_SIN_ROL,
 *       PARTICIPANTES_REQUERIDOS, MONTO_REQUERIDO, COMENTARIO_REQUERIDO
 *   409 CADENA_VACIA, ANTES_DE_INICIO, REPORTE_PENDIENTE, ESTADO_INCONSISTENTE
 */
export function transicion<A extends Accion>(
  actual: Situacion,
  accion: A,
  contexto: ContextoDe<A>,
): Situacion {
  if (TERMINALES.includes(actual.estado)) {
    throw conflicto('ESTADO_TERMINAL', `Una solicitud ${actual.estado} ya no admite acciones`);
  }
  if (!PERMITIDAS[actual.estado].includes(accion)) {
    throw conflicto(
      'TRANSICION_INVALIDA',
      `No se puede ${accion} una solicitud en estado ${actual.estado}`,
    );
  }

  // TypeScript no correlaciona `accion` con el tipo de `contexto` dentro del switch: el
  // tipo de transicion<A> ya lo garantiza para quien llama.
  const c: unknown = contexto;
  switch (accion) {
    case 'enviar':
      return enviar(c as ContextoDe<'enviar'>);
    case 'aprobar':
      return aprobar(actual, c as ContextoDe<'aprobar'>);
    case 'observar':
      return observar(actual, c as ContextoDe<'observar'>);
    case 'reenviar':
      return reenviar(actual);
    case 'rechazar':
      return rechazar(actual, c as ContextoDe<'rechazar'>);
    case 'iniciar':
      return iniciar(actual, c as ContextoDe<'iniciar'>);
    case 'cerrar':
      return cerrar(actual, c as ContextoDe<'cerrar'>);
  }
}
