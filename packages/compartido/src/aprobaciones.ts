import { z } from 'zod';
import type { EstadoSolicitud, RolUsuario } from './enums.js';
import type { EventoResumen, PersonaBreve } from './eventos.js';
import type { TipoTramitePublico } from './solicitudes.js';

/**
 * Cadena de aprobacion: la bandeja de quien firma y su decision. La API valida con estos
 * esquemas y la web arma el formulario con ellos.
 */

/** Como se nombra cada rol ante el estudiante ("ahora la revisa Dirección de escuela"). */
export const NOMBRES_ROL: Record<RolUsuario, string> = {
  ESTUDIANTE: 'Estudiante',
  PROMOTOR: 'Promotoría',
  DOCENTE: 'Docente responsable',
  TUTOR: 'Tutoría',
  DIRECTOR: 'Dirección de escuela',
  DECANO: 'Decanato',
  SECRETARIA: 'Secretaría',
  ADMIN: 'Administración',
};

export const ACCIONES_DECISION = ['APROBAR', 'OBSERVAR', 'RECHAZAR'] as const;
export type AccionDecision = (typeof ACCIONES_DECISION)[number];

/**
 * Lo que se puede marcar al observar: los campos del formulario de ese tipo de tramite, con
 * su etiqueta. Las columnas que gobiernan el tramite (evento, docente, fechas, monto) y la
 * lista de participantes, si el tipo las usa; despues, cada campo de su esquemaCampos.
 */
export interface CampoObservable {
  clave: string;
  etiqueta: string;
  /** En que paso del formulario se corrige. */
  paso: 'datos' | 'participantes' | 'documentos';
}

export function camposObservables(tipo: TipoTramitePublico): CampoObservable[] {
  const campos: CampoObservable[] = [];
  if (tipo.requiereEvento || tipo.tiposEvento.length > 0) {
    campos.push({ clave: 'eventoId', etiqueta: 'Evento', paso: 'datos' });
  }
  if (tipo.pasos.some((p) => p.rolAprobador === 'TUTOR' || p.rolAprobador === 'DOCENTE')) {
    campos.push({ clave: 'docenteResponsableId', etiqueta: 'Docente responsable', paso: 'datos' });
  }
  if (tipo.pideFechas) {
    campos.push(
      { clave: 'fechaSalida', etiqueta: 'Desde (salida)', paso: 'datos' },
      { clave: 'fechaRetorno', etiqueta: 'Hasta (retorno)', paso: 'datos' },
    );
  }
  if (tipo.permiteMonto) {
    campos.push({ clave: 'montoSolicitado', etiqueta: 'Monto solicitado', paso: 'datos' });
  }
  if (tipo.esGrupal) {
    campos.push({ clave: 'participantes', etiqueta: 'Quiénes van', paso: 'participantes' });
  }
  for (const campo of tipo.esquemaCampos) {
    campos.push({
      clave: campo.clave,
      etiqueta: campo.etiqueta,
      paso: campo.tipo === 'archivo' ? 'documentos' : 'datos',
    });
  }
  return campos;
}

const montoAprobado = z
  .number('Escribe el monto que apruebas')
  .positive('El monto aprobado debe ser mayor que cero')
  .max(99_999_999.99)
  .refine((m) => Math.abs(Math.round(m * 100) - m * 100) < 1e-6, {
    error: 'Usa como mucho dos decimales',
  });

/**
 * La decision de quien firma. Al observar, ademas, los campos que hay que corregir (sus
 * claves, de camposObservables: la API las valida contra el tipo). Al aprobar un tramite con
 * monto, el monto que aprueba ese paso (la API exige que no pase de lo solicitado ni de lo
 * que aprobo el paso anterior).
 */
export const decisionSchema = z
  .object({
    accion: z.enum(ACCIONES_DECISION),
    comentario: z.string().trim().max(2000, 'El comentario es demasiado largo').default(''),
    camposObservados: z
      .array(z.string().trim().min(1).max(60))
      .max(40)
      .refine((c) => new Set(c).size === c.length, { error: 'Un campo marcado dos veces' })
      .default([]),
    montoAprobado: montoAprobado.nullish(),
  })
  .refine((d) => d.accion === 'APROBAR' || d.comentario !== '', {
    error: 'Escribe un comentario: el estudiante necesita saber que corregir o por que',
    path: ['comentario'],
  })
  .refine((d) => d.accion === 'OBSERVAR' || d.camposObservados.length === 0, {
    error: 'Solo se marcan campos al observar',
    path: ['camposObservados'],
  })
  // La API exige lo mismo que la pantalla. Solo valida decisiones nuevas: las observaciones
  // ya guardadas sin campos siguen siendo validas (la tabla no lo restringe).
  .refine((d) => d.accion !== 'OBSERVAR' || d.camposObservados.length > 0, {
    error: 'Marca al menos un campo: el estudiante sabrá dónde corregir.',
    path: ['camposObservados'],
  })
  .refine((d) => d.accion === 'APROBAR' || d.montoAprobado == null, {
    error: 'El monto solo se fija al aprobar',
    path: ['montoAprobado'],
  });

export type DecisionEntrada = z.input<typeof decisionSchema>;
export type DecisionSolicitud = z.infer<typeof decisionSchema>;

const DIA_MS = 86_400_000;
/** Lima esta en UTC-5 todo el anio (sin horario de verano). */
const DESFASE_LIMA_MS = 5 * 3_600_000;

/** Numero de dia (desde 1970-01-01) de la fecha de Lima en que cae `instante`. */
const diaLima = (instante: Date): number =>
  Math.floor((instante.getTime() - DESFASE_LIMA_MS) / DIA_MS);

/** 1970-01-01 fue jueves: con este corrimiento, 0 = lunes ... 6 = domingo. */
const esHabil = (dia: number): boolean => (((dia + 3) % 7) + 7) % 7 < 5;

/**
 * Cuantos dias habiles (lunes a viernes, hora de Lima) lleva esperando: los dias habiles
 * despues del dia en que llego, hasta hoy inclusive. Llego el viernes: el lunes lleva 1. Los
 * feriados todavia no se descuentan.
 */
export function diasDeEspera(esperaDesde: Date, ahora: Date): number {
  const desde = diaLima(esperaDesde);
  const hasta = diaLima(ahora);
  if (hasta <= desde) return 0;
  const total = hasta - desde;
  const semanas = Math.floor(total / 7);
  let habiles = semanas * 5;
  for (let d = desde + semanas * 7 + 1; d <= hasta; d++) if (esHabil(d)) habiles++;
  return habiles;
}

/** Lo que espera mi firma, para el contador de la navegacion. */
export interface PendientesBandeja {
  solicitudes: number;
  /** Eventos por verificar (0 si no verifico eventos). */
  eventos: number;
}

/** Una solicitud que me toca firmar. */
export interface SolicitudEnBandeja<TFecha = string> {
  id: number;
  codigo: string;
  estado: EstadoSolicitud;
  pasoActual: number;
  /** Rol que firma el paso actual y si el paso es obligatorio. */
  paso: { rolAprobador: RolUsuario; obligatorio: boolean; diasLimite: number | null };
  /** Desde cuando espera y hasta cuando tiene plazo (null si el paso no tiene limite). */
  esperaDesde: TFecha;
  venceEn: TFecha | null;
  tipo: { codigo: string; nombre: string };
  solicitante: PersonaBreve;
  evento: { id: number; titulo: string } | null;
  participantes: number;
  /** Codigo de alumno del solicitante, para buscarlo en la bandeja. */
  codigoAlumno: string | null;
  /** Para cuando: el primer dia que falta (fechaSalida) o el inicio del evento. */
  paraCuando: string | null;
  /** Lo que pide, si el tramite lleva monto. */
  montoSolicitado: string | null;
}

export interface Bandeja<TFecha = string> {
  solicitudes: SolicitudEnBandeja<TFecha>[];
  /** Para quien verifica eventos: los PENDIENTES (vacio para los demas). */
  eventos: EventoResumen<TFecha>[];
}
