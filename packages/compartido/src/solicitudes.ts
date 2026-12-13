import { z } from 'zod';
import { EstadoSolicitud } from './enums.js';
import type { RolParticipante, RolUsuario, TipoDocumento, Decision, TipoEvento } from './enums.js';
import type { PersonaBreve } from './eventos.js';
import type { MiniPaso } from './tableros.js';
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

/**
 * A quien se agrega: una cuenta (usuarioId) o una fila del padron (padronId), que puede no
 * tener cuenta todavia. Uno de los dos, no ambos.
 */
export const agregarParticipanteSchema = z
  .object({
    usuarioId: id.optional(),
    padronId: id.optional(),
    /** LIDER no se asigna: es siempre el solicitante. */
    rol: z.enum(['INTEGRANTE', 'DOCENTE_ACOMPANANTE']).default('INTEGRANTE'),
  })
  .refine((p) => (p.usuarioId === undefined) !== (p.padronId === undefined), {
    error: 'Indica usuarioId o padronId (uno de los dos)',
  });

/**
 * Quienes arman tramites grupales y por eso pueden buscar estudiantes (en el padron y entre
 * las cuentas) para agregarlos. El resto recibe 403.
 */
export const ROLES_BUSCAN_ESTUDIANTES = [
  'ESTUDIANTE',
  'DOCENTE',
  'TUTOR',
] as const satisfies readonly RolUsuario[];

/** Busqueda de estudiantes para agregar a una solicitud: en el padron y entre las cuentas. */
export const buscarEstudiantesQuerySchema = z.object({
  q: z.string().trim().min(2, 'Escribe al menos 2 letras').max(100),
});

export type CrearSolicitud = z.infer<typeof crearSolicitudSchema>;
export type EditarSolicitud = z.infer<typeof editarSolicitudSchema>;
export type ListarMisSolicitudesQuery = z.infer<typeof listarMisSolicitudesQuerySchema>;
export type AgregarParticipante = z.infer<typeof agregarParticipanteSchema>;
export type BuscarEstudiantesQuery = z.infer<typeof buscarEstudiantesQuerySchema>;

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

/** Un tipo en el catalogo para elegir el tramite. */
export interface TipoTramiteCatalogo extends TipoTramitePublico {
  /**
   * Cuanto suelen tardar, en horas: la mediana real (un tramite trabado no la infla), desde el envio hasta la ultima firma, de
   * los tramites aprobados de este tipo. null si todavia no hay ninguno.
   */
  medianaHoras: number | null;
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
  /** La cadena en miniatura: el estado de cada paso. */
  pasos: MiniPaso[];
}

export interface PaginaSolicitudes<TFecha = string> {
  solicitudes: SolicitudResumen<TFecha>[];
  siguienteCursor: string | null;
}

/** Una persona en la busqueda de docentes o companeros (GET /api/usuarios). */
export interface PersonaBuscada extends PersonaBreve {
  codigoAlumno: string | null;
}

/**
 * Quien va en una solicitud. Puede no tener cuenta todavia (usuarioId null): se agrego desde
 * el padron y le llego un correo para crearla.
 */
export interface ParticipanteSolicitud {
  /** Id de la fila: con el se quita. */
  id: number;
  usuarioId: number | null;
  /** Su fila del padron, si se agrego desde ahi (o su cuenta viene de ahi). */
  padronId: number | null;
  nombres: string;
  apellidos: string;
  codigoAlumno: string | null;
  rol: RolParticipante;
  confirmado: boolean;
}

/**
 * Un estudiante que se puede agregar a una solicitud: del padron (con o sin cuenta) o una
 * cuenta de estudiante que no viene del padron. Nunca lleva su correo.
 */
export interface EstudianteBuscado {
  usuarioId: number | null;
  padronId: number | null;
  nombres: string;
  apellidos: string;
  codigoAlumno: string | null;
  anioIngreso: number | null;
}

export interface FirmaSolicitud<TFecha = string> {
  paso: number;
  decision: Decision;
  comentario: string | null;
  firmadaEn: TFecha;
  /** null: la firmo el sistema (decision OMITIDA, paso opcional vencido). */
  aprobador: PersonaBreve | null;
  /** Al observar: las claves de los campos a corregir (vacio en observaciones antiguas). */
  camposObservados: string[];
  /** Al aprobar con monto: lo que aprobo este paso ("800.00"). */
  montoAprobado: string | null;
}

/** Cuando el estudiante reenvio una solicitud observada, y a que paso volvio. */
export interface ReenvioSolicitud<TFecha = string> {
  paso: number;
  reenviadaEn: TFecha;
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
  /** Cada reenvio despues de una observacion, en orden. */
  reenvios: ReenvioSolicitud<TFecha>[];
  documentos: DocumentoSolicitud<TFecha>[];
}
