import { z } from 'zod';
import { ModalidadEvento, TipoEvento } from './enums.js';
import type { EstadoEvento, RolUsuario } from './enums.js';
import { normalizarEtiqueta } from './texto.js';

/** Pueden verificar y rechazar, y ven eventos en cualquier estado. */
export const ROLES_VERIFICADORES = ['DOCENTE', 'DIRECTOR'] as const satisfies RolUsuario[];
/** Sus eventos nacen VERIFICADOS. */
export const ROLES_CREAN_VERIFICADO = [
  'PROMOTOR',
  'DOCENTE',
  'DIRECTOR',
] as const satisfies RolUsuario[];

// ---------------------------------------------------------------------------
// Piezas
// ---------------------------------------------------------------------------

const texto = (max: number) => z.string().trim().min(1).max(max);
const url = z.url({ protocol: /^https?$/ }).max(500);
/** Fecha y hora ISO 8601 con zona: "2026-12-09T08:00:00-05:00" o "...Z". */
const fechaHora = z.iso.datetime({ offset: true }).transform((valor) => new Date(valor));

const etiquetas = z
  .array(
    texto(50)
      .transform(normalizarEtiqueta)
      .pipe(z.string().min(1, 'La etiqueta no puede quedar vacia')),
  )
  .max(10)
  .transform((lista) => [...new Set(lista)]);

interface FechasEvento {
  fechaInicio?: Date | undefined;
  fechaFin?: Date | undefined;
  inscripcionCierra?: Date | null | undefined;
}

/** fechaFin >= fechaInicio e inscripcionCierra <= fechaInicio (si ambas estan). */
function revisarFechas(fechas: FechasEvento, ctx: z.RefinementCtx): void {
  const { fechaInicio, fechaFin, inscripcionCierra } = fechas;
  if (fechaInicio && fechaFin && fechaFin < fechaInicio) {
    ctx.addIssue({
      code: 'custom',
      path: ['fechaFin'],
      message: 'fechaFin no puede ser anterior a fechaInicio',
    });
  }
  if (fechaInicio && inscripcionCierra && inscripcionCierra > fechaInicio) {
    ctx.addIssue({
      code: 'custom',
      path: ['inscripcionCierra'],
      message: 'inscripcionCierra no puede ser posterior a fechaInicio',
    });
  }
}

/** El servicio la aplica al estado final de un PATCH parcial (lo nuevo + lo guardado). */
export const fechasEventoSchema = z
  .object({ fechaInicio: z.date(), fechaFin: z.date(), inscripcionCierra: z.date().nullable() })
  .superRefine(revisarFechas);

// ---------------------------------------------------------------------------
// Entrada
// ---------------------------------------------------------------------------

const camposOpcionales = {
  sede: texto(200).nullable(),
  ciudad: texto(100).nullable(),
  pais: texto(100),
  inscripcionCierra: fechaHora.nullable(),
  costo: z.number().nonnegative().max(99_999_999.99).nullable(), // null o 0 = gratuito
  moneda: z.string().regex(/^[A-Z]{3}$/, 'Codigo ISO 4217, p. ej. PEN'),
  urlOficial: url.nullable(),
  aficheUrl: url.nullable(),
  otorgaCertificado: z.boolean(),
  premio: texto(300).nullable(),
  requiereViaje: z.boolean(),
  etiquetas,
};

const camposObligatorios = {
  titulo: texto(200),
  tipo: z.enum(TipoEvento),
  descripcion: texto(10_000),
  organizador: texto(200),
  modalidad: z.enum(ModalidadEvento),
  fechaInicio: fechaHora,
  fechaFin: fechaHora,
};

export const crearEventoSchema = z
  .object({
    ...camposObligatorios,
    ...z.object(camposOpcionales).partial().shape,
  })
  .superRefine(revisarFechas);

export const editarEventoSchema = z
  .object({ ...camposObligatorios, ...camposOpcionales })
  .partial()
  .refine((cambios) => Object.keys(cambios).length > 0, 'Envia al menos un campo para editar')
  .superRefine(revisarFechas);

export const rechazarEventoSchema = z.object({
  motivo: texto(1000),
});

export const ORDENES_EVENTOS = ['fechaInicio', 'inscripcionCierra'] as const;

/** Un dia (YYYY-MM-DD) de Lima, al inicio o al final. */
const diaLima = (finDelDia: boolean) =>
  z.iso
    .date()
    .transform((dia) => new Date(`${dia}T${finDelDia ? '23:59:59.999' : '00:00:00.000'}-05:00`));

export const listarEventosQuerySchema = z
  .object({
    tipo: z.enum(TipoEvento).optional(),
    modalidad: z.enum(ModalidadEvento).optional(),
    gratuito: z.stringbool().optional(),
    etiqueta: texto(50).transform(normalizarEtiqueta).optional(),
    requiereViaje: z.stringbool().optional(),
    otorgaCertificado: z.stringbool().optional(),
    /** Eventos que siguen en curso o empiezan desde este dia (fechaFin >= desde). */
    desde: diaLima(false).optional(),
    /** Eventos que empiezan hasta este dia (fechaInicio <= hasta). */
    hasta: diaLima(true).optional(),
    q: texto(100).optional(),
    soloVerificados: z.stringbool().default(true),
    orden: z.enum(ORDENES_EVENTOS).default('fechaInicio'),
    cursor: z.string().max(500).optional(),
    limite: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine((q) => !q.desde || !q.hasta || q.desde <= q.hasta, {
    path: ['hasta'],
    error: 'hasta no puede ser anterior a desde',
  });

// ---------------------------------------------------------------------------
// Salida. TFecha es string en lo que llega por JSON (la web) y Date en la API.
// ---------------------------------------------------------------------------

export type CrearEvento = z.infer<typeof crearEventoSchema>;
export type EditarEvento = z.infer<typeof editarEventoSchema>;
export type RechazarEvento = z.infer<typeof rechazarEventoSchema>;
export type ListarEventosQuery = z.infer<typeof listarEventosQuerySchema>;
export type OrdenEventos = (typeof ORDENES_EVENTOS)[number];

export interface EventoResumen<TFecha = string> {
  id: number;
  titulo: string;
  tipo: TipoEvento;
  modalidad: ModalidadEvento;
  organizador: string;
  sede: string | null;
  ciudad: string | null;
  fechaInicio: TFecha;
  fechaFin: TFecha;
  inscripcionCierra: TFecha | null;
  costo: string | null; // decimal como texto, p. ej. "150.00"
  moneda: string;
  otorgaCertificado: boolean;
  requiereViaje: boolean;
  aficheUrl: string | null;
  estado: EstadoEvento;
  /** Nombre de la fuente de la que lo importo el agregador ("Devpost"); null si se publico en Convoca. */
  fuente: string | null;
  etiquetas: string[];
}

export interface PaginaEventos<TFecha = string> {
  eventos: EventoResumen<TFecha>[];
  /** null cuando no hay mas: pasar tal cual en ?cursor= para la pagina siguiente. */
  siguienteCursor: string | null;
}

export interface TramiteAplicable {
  codigo: string;
  nombre: string;
  descripcion: string;
}

export interface FichaEvento<TFecha = string> extends EventoResumen<TFecha> {
  descripcion: string;
  pais: string;
  urlOficial: string | null;
  premio: string | null;
  creadoPorId: number | null;
  verificadoPorId: number | null;
  motivoRechazo: string | null;
  inscritos: number; // inscripciones no canceladas
  /** Quien pregunta tiene una inscripcion no cancelada (false sin sesion). */
  inscrito: boolean;
  /** Tramites que se pueden pedir desde este evento (tipos_tramite.tipos_evento). */
  tramites: TramiteAplicable[];
  equipos: number;
  creadoEn: TFecha;
  actualizadoEn: TFecha;
}

export interface PersonaBreve {
  id: number;
  nombres: string;
  apellidos: string;
}

export interface EquipoDeEvento {
  id: number;
  nombre: string;
  cupo: number;
  abierto: boolean;
  estado: string;
  lider: PersonaBreve;
  miembros: (PersonaBreve & { rolTecnico: string | null })[];
}

export interface InscripcionEvento<TFecha = string> {
  eventoId: number;
  estado: string;
  creadaEn: TFecha;
}
