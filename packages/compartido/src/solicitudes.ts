import { z } from 'zod';
import { EstadoSolicitud } from './enums.js';
import type { RolParticipante, RolUsuario, TipoDocumento, Decision, TipoEvento } from './enums.js';
import type { PersonaBreve } from './eventos.js';
import type { Campo } from './tramites.js';

/** Estados en los que el solicitante puede editar y gestionar participantes. */
export const ESTADOS_EDITABLES = ['BORRADOR', 'OBSERVADA'] as const satisfies EstadoSolicitud[];

const id = z.number().int().positive();
// Decimal(10, 2) en la base. Si viene, debe ser mayor que cero.
const monto = z.number().positive('El monto debe ser mayor que cero').max(99_999_999.99);
const datos = z.record(z.string(), z.unknown());
const dia = z.iso.date('Usa el formato AAAA-MM-DD');

// ---------------------------------------------------------------------------
// Entrada
// ---------------------------------------------------------------------------

export const crearSolicitudSchema = z.object({
  /** Codigo del tipo de tramite, p. ej. "HACKATON". */
  tipo: z.string().trim().min(1).max(40),
  eventoId: id.nullish(),
  docenteResponsableId: id.nullish(),
  montoSolicitado: monto.nullish(),
  /** Si el tramite pideFechas: dias en que el estudiante deja de asistir ("AAAA-MM-DD"). */
  fechaSalida: dia.nullish(),
  fechaRetorno: dia.nullish(),
  /** Respuestas (parciales) al formulario: se validan contra el esquemaCampos del tipo. */
  datos: datos.default({}),
});

/**
 * El tipo no se cambia. `datos` se MEZCLA con las respuestas guardadas: basta mandar los
 * campos que cambiaron (asi el borrador se guarda campo por campo). Un campo en null o ""
 * se borra.
 */
export const editarSolicitudSchema = z
  .object({
    eventoId: id.nullable(),
    docenteResponsableId: id.nullable(),
    montoSolicitado: monto.nullable(),
    fechaSalida: dia.nullable(),
    fechaRetorno: dia.nullable(),
    datos,
  })
  .partial()
  .refine((cambios) => Object.keys(cambios).length > 0, 'Envia al menos un campo para editar');

export const listarMisSolicitudesQuerySchema = z.object({
  estado: z.enum(EstadoSolicitud).optional(),
  /** Codigo del tipo de tramite. */
  tipo: z.string().trim().min(1).max(40).optional(),
  cursor: z.string().max(500).optional(),
  limite: z.coerce.number().int().min(1).max(100).default(20),
});

export const agregarParticipanteSchema = z.object({
  usuarioId: id,
  /** LIDER no se asigna: es siempre el solicitante. */
  rol: z.enum(['INTEGRANTE', 'DOCENTE_ACOMPANANTE']).default('INTEGRANTE'),
});

export type CrearSolicitud = z.infer<typeof crearSolicitudSchema>;
export type EditarSolicitud = z.infer<typeof editarSolicitudSchema>;
export type ListarMisSolicitudesQuery = z.infer<typeof listarMisSolicitudesQuerySchema>;
export type AgregarParticipante = z.infer<typeof agregarParticipanteSchema>;

// ---------------------------------------------------------------------------
// Salida. TFecha: string por JSON (web), Date en la API.
// ---------------------------------------------------------------------------

export interface PasoTramite {
  orden: number;
  rolAprobador: RolUsuario;
  obligatorio: boolean;
  diasLimite: number | null;
}

export interface TipoTramitePublico {
  codigo: string;
  nombre: string;
  descripcion: string;
  esquemaCampos: Campo[];
  requiereEvento: boolean;
  /** El formulario pide el rango salida-retorno (fechaSalida, fechaRetorno). */
  pideFechas: boolean;
  esGrupal: boolean;
  permiteMonto: boolean;
  generaConstancia: boolean;
  /** Tipos de evento desde los que se puede pedir (vacio: no se pide desde un evento). */
  tiposEvento: TipoEvento[];
  pasos: PasoTramite[];
}

export interface SolicitudResumen<TFecha = string> {
  id: number;
  codigo: string;
  estado: EstadoSolicitud;
  pasoActual: number | null;
  /** Rol que firma el paso actual (null si no hay paso pendiente). */
  pasoRol: RolUsuario | null;
  tipo: { codigo: string; nombre: string };
  evento: { id: number; titulo: string } | null;
  montoSolicitado: string | null;
  creadaEn: TFecha;
  actualizadaEn: TFecha;
  /** Como figura el usuario que pregunta. */
  miRol: 'SOLICITANTE' | 'PARTICIPANTE';
}

export interface PaginaSolicitudes<TFecha = string> {
  solicitudes: SolicitudResumen<TFecha>[];
  siguienteCursor: string | null;
}

/** Una persona en la busqueda de docentes o companeros (GET /api/usuarios). */
export interface PersonaBuscada extends PersonaBreve {
  codigoAlumno: string | null;
}

export interface ParticipanteSolicitud {
  usuario: PersonaBreve & { codigoAlumno: string | null };
  rol: RolParticipante;
  confirmado: boolean;
}

export interface FirmaSolicitud<TFecha = string> {
  paso: number;
  decision: Decision;
  comentario: string | null;
  firmadaEn: TFecha;
  /** null: la firmo el sistema (decision OMITIDA, paso opcional vencido). */
  aprobador: PersonaBreve | null;
}

export interface DocumentoSolicitud<TFecha = string> {
  id: number;
  tipo: TipoDocumento;
  plantillaId: number | null;
  generadoEn: TFecha;
  /** Nombre con que se subio el adjunto (null en los generados y en los antiguos). */
  nombreArchivo: string | null;
  tipoMime: string | null;
  tamanoBytes: number | null;
}

export interface DetalleSolicitud<TFecha = string> {
  id: number;
  codigo: string;
  estado: EstadoSolicitud;
  pasoActual: number | null;
  /** Desde cuando espera decision el paso actual. */
  pasoIniciadoEn: TFecha | null;
  /** "AAAA-MM-DD" (dias de Lima) o null. */
  fechaSalida: string | null;
  fechaRetorno: string | null;
  datos: Record<string, unknown>;
  montoSolicitado: string | null;
  montoAprobado: string | null;
  enviadaEn: TFecha | null;
  cerradaEn: TFecha | null;
  creadaEn: TFecha;
  actualizadaEn: TFecha;
  tipo: TipoTramitePublico;
  evento: { id: number; titulo: string; fechaInicio: TFecha; fechaFin: TFecha } | null;
  solicitante: PersonaBreve;
  docenteResponsable: PersonaBreve | null;
  participantes: ParticipanteSolicitud[];
  /** Decisiones de los aprobadores en orden (aprobaciones, solo insercion). */
  firmas: FirmaSolicitud<TFecha>[];
  documentos: DocumentoSolicitud<TFecha>[];
}
