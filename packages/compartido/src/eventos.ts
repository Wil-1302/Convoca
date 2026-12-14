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

/** Como se nombra cada tipo y modalidad (web, vista previa al compartir, calendario). */
export const NOMBRES_TIPO_EVENTO: Record<TipoEvento, string> = {
  HACKATON: 'Hackatón',
  CONGRESO: 'Congreso',
  CONCURSO: 'Concurso',
  BECA: 'Beca',
  TALLER: 'Taller',
  FERIA: 'Feria',
  OTRO: 'Convocatoria',
};

export const NOMBRES_MODALIDAD: Record<ModalidadEvento, string> = {
  PRESENCIAL: 'Presencial',
  VIRTUAL: 'Virtual',
  HIBRIDO: 'Híbrido',
};

// ---------------------------------------------------------------------------
// Portadas
// ---------------------------------------------------------------------------

/**
 * Dominios de los que se muestran imagenes de eventos importados. Tienen que estar tambien en
 * img-src de la CSP (infra/nginx/entrypoint.sh; un test lo comprueba). Una imagen de otro
 * dominio no se muestra: el evento usa su portada generada.
 */
export const DOMINIOS_IMAGEN_EXTERNA = ['d112y698adiu2z.cloudfront.net'] as const;

/** La portada subida en Convoca: el navegador la recorta y la reduce a esto antes de subirla. */
export const PORTADA = {
  ancho: 1200,
  alto: 630, // 1,91:1, la proporcion de las vistas previas de WhatsApp y Open Graph
  maximoBytes: 2 * 1024 * 1024,
  tipos: ['image/webp', 'image/jpeg', 'image/png'],
} as const;
export type TipoPortada = (typeof PORTADA.tipos)[number];

/** portadas/<id del usuario que la subio>/<uuid>.<ext>: el servidor la elige, nunca el cliente. */
export const CLAVE_PORTADA = /^portadas\/\d+\/[0-9a-f-]{36}\.(webp|jpg|png)$/;

/**
 * La imagen de un evento ya resuelta: "ancha" es una portada 1200x630 subida en Convoca;
 * "logo", la imagen de la fuente (en Devpost, un cuadrado), que se muestra entera sobre la
 * portada generada.
 */
export interface PortadaEvento {
  url: string;
  forma: 'ancha' | 'logo';
}

/**
 * Solo https y de un dominio admitido; si no, null (se usa la portada generada). Sin `URL`:
 * este paquete es codigo puro, sin tipos del navegador ni de Node.
 */
export function imagenExternaAdmitida(url: string | null): string | null {
  if (!url) return null;
  const host = /^https:\/\/([^/?#:@\s]+)(?:[/?#]|$)/i.exec(url)?.[1]?.toLowerCase();
  return host && (DOMINIOS_IMAGEN_EXTERNA as readonly string[]).includes(host) ? url : null;
}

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
  /** La que devuelve POST /api/eventos/portadas. null la quita. */
  portadaClave: z.string().regex(CLAVE_PORTADA, 'Portada invalida').nullable(),
  requisitos: texto(5000).nullable(),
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
    /** Varios tipos separados por coma ("HACKATON,CONCURSO"): el selector de un tramite. */
    tipos: z
      .string()
      .max(200)
      .transform((v) => v.split(',').filter(Boolean))
      .pipe(z.array(z.enum(TipoEvento)).min(1))
      .optional(),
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
    /** Solo eventos con la inscripcion abierta (cierre futuro; sin cierre, que no empezaron). */
    abiertas: z.stringbool().optional(),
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
/** Lo que manda la web para editar (fechas como texto ISO). */
export type EditarEventoEntrada = z.input<typeof editarEventoSchema>;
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
  /** null: la web dibuja la portada generada. */
  portada: PortadaEvento | null;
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
  requisitos: string | null;
  creadoPorId: number | null;
  verificadoPorId: number | null;
  /**
   * Quien lo verifico, para mostrar "Verificado por ...". null si no esta verificado o si lo
   * verifico la fuente confiable de la que vino (autoVerificar).
   */
  verificadoPor: PersonaBreve | null;
  motivoRechazo: string | null;
  /** Estudiantes (rol ESTUDIANTE vigente) con una inscripcion no cancelada: solo el numero. */
  estudiantesInscritos: number;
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

export interface PortadaSubida {
  clave: string;
}

export interface InscripcionEvento<TFecha = string> {
  eventoId: number;
  estado: string;
  creadaEn: TFecha;
}

// ---------------------------------------------------------------------------
// Sugerencia para el formulario de evento
// ---------------------------------------------------------------------------

/**
 * Lo que alguien de afuera (p. ej. una IA que leyo un enlace o un afiche) propone para el
 * formulario de evento. Las fechas van como las escribe una persona en el formulario:
 * "AAAA-MM-DDTHH:MM" en hora de Lima. Los campos de `revisar` se marcan para que una persona
 * los mire antes de publicar. Nada de esto se guarda: solo llena el formulario.
 */
export const CAMPOS_SUGERIBLES = [
  'titulo',
  'tipo',
  'modalidad',
  'organizador',
  'descripcion',
  'fechaInicio',
  'fechaFin',
  'inscripcionCierra',
  'sede',
  'ciudad',
  'urlOficial',
  'costo',
  'requisitos',
  'premio',
  'otorgaCertificado',
  'requiereViaje',
] as const;
export type CampoSugerible = (typeof CAMPOS_SUGERIBLES)[number];

const horaLimaLocal = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'AAAA-MM-DDTHH:MM');

export const sugerenciaEventoSchema = z.object({
  valores: z
    .object({
      titulo: z.string().max(200),
      tipo: z.enum(TipoEvento),
      modalidad: z.enum(ModalidadEvento),
      organizador: z.string().max(200),
      descripcion: z.string().max(10_000),
      fechaInicio: horaLimaLocal,
      fechaFin: horaLimaLocal,
      inscripcionCierra: horaLimaLocal,
      sede: z.string().max(200),
      ciudad: z.string().max(100),
      urlOficial: z.string().max(500),
      costo: z.number().nonnegative(),
      requisitos: z.string().max(5000),
      premio: z.string().max(300),
      otorgaCertificado: z.boolean(),
      requiereViaje: z.boolean(),
    })
    .partial(),
  revisar: z.array(z.enum(CAMPOS_SUGERIBLES)).default([]),
  /** De donde salio, para decirselo a la persona: "un enlace de Devpost", "un afiche". */
  origen: z.string().max(120).optional(),
});
export type SugerenciaEvento = z.infer<typeof sugerenciaEventoSchema>;
