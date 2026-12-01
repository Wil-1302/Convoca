import { createHash } from 'node:crypto';
import type { ModalidadEvento, TipoEvento } from './generated/prisma/enums.js';
import { normalizarEtiqueta } from './texto.js';
import type { EventoCrudo } from './tipos.js';

/** Lo que se guarda en eventos (mas fuenteId, estado y fuenteHash, que pone guardar.ts). */
export interface EventoNormalizado {
  fuenteExternaRef: string;
  titulo: string;
  tipo: TipoEvento;
  descripcion: string;
  organizador: string;
  modalidad: ModalidadEvento;
  sede: string | null;
  ciudad: string | null;
  pais: string;
  fechaInicio: Date;
  fechaFin: Date;
  inscripcionCierra: Date | null;
  costo: number | null;
  moneda: string;
  urlOficial: string | null;
  aficheUrl: string | null;
  otorgaCertificado: boolean;
  premio: string | null;
  requiereViaje: boolean;
  etiquetas: string[];
}

export class ErrorNormalizacion extends Error {
  constructor(ref: string, motivo: string) {
    super(`[${ref}] ${motivo}`);
    this.name = 'ErrorNormalizacion';
  }
}

const DIA = /^\d{4}-\d{2}-\d{2}$/;
const FECHA_HORA_CON_ZONA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/**
 * Un dia suelto se interpreta en hora de Lima (UTC-5, sin horario de verano): el
 * inicio a las 00:00 y el fin a las 23:59:59.999. Una fecha y hora debe traer zona.
 */
function aFecha(valor: string, extremo: 'inicio' | 'fin', ref: string): Date {
  let fecha: Date | undefined;
  if (DIA.test(valor)) {
    fecha = new Date(`${valor}T${extremo === 'inicio' ? '00:00:00.000' : '23:59:59.999'}-05:00`);
  } else if (FECHA_HORA_CON_ZONA.test(valor)) {
    fecha = new Date(valor);
  }
  if (!fecha || Number.isNaN(fecha.getTime())) {
    throw new ErrorNormalizacion(ref, `fecha invalida: "${valor}"`);
  }
  return fecha;
}

/** Recorta a la longitud de la columna; vacio pasa a null. */
function texto(valor: string | null | undefined, max: number): string | null {
  const limpio = valor?.replace(/\s+/g, ' ').trim();
  if (!limpio) return null;
  return limpio.length > max ? `${limpio.slice(0, max - 1)}…` : limpio;
}

function url(valor: string | null | undefined): string | null {
  if (!valor) return null;
  const completa = valor.startsWith('//') ? `https:${valor}` : valor;
  try {
    const parseada = new URL(completa);
    if (parseada.protocol !== 'http:' && parseada.protocol !== 'https:') return null;
    return completa.length <= 500 ? completa : null;
  } catch {
    return null;
  }
}

function modalidad(crudo: EventoCrudo): ModalidadEvento {
  if (crudo.online) return crudo.lugar ? 'HIBRIDO' : 'VIRTUAL';
  return 'PRESENCIAL';
}

/**
 * Aplica a un evento externo las mismas reglas que la API exige a uno creado a mano:
 * fechaFin >= fechaInicio, inscripcionCierra <= fechaInicio, longitudes de columna,
 * URLs http(s) y etiquetas normalizadas. Lanza ErrorNormalizacion si no se puede.
 */
export function normalizar(crudo: EventoCrudo, fuente: { nombre: string }): EventoNormalizado {
  const ref = crudo.ref.trim();
  if (!ref || ref.length > 200) throw new ErrorNormalizacion(crudo.ref, 'ref vacia o muy larga');

  const titulo = texto(crudo.titulo, 200);
  if (!titulo) throw new ErrorNormalizacion(ref, 'sin titulo');

  const fechaInicio = aFecha(crudo.inicio, 'inicio', ref);
  const fechaFin = aFecha(crudo.fin ?? crudo.inicio, 'fin', ref);
  if (fechaFin < fechaInicio) throw new ErrorNormalizacion(ref, 'fechaFin anterior a fechaInicio');

  // Un cierre posterior al inicio no cabe en el modelo: sin cierre, la API permite
  // inscribirse hasta fechaInicio, que es lo mas cercano.
  let inscripcionCierra = crudo.cierreInscripcion
    ? aFecha(crudo.cierreInscripcion, 'fin', ref)
    : null;
  if (inscripcionCierra && inscripcionCierra > fechaInicio) inscripcionCierra = null;

  const organizador = texto(crudo.organizador, 200) ?? fuente.nombre;
  const descripcion =
    texto(crudo.descripcion, 10_000) ?? `${titulo}. Publicado por ${organizador}.`;

  const costo = crudo.costo ?? null;
  if (costo !== null && (!Number.isFinite(costo) || costo < 0 || costo > 99_999_999.99)) {
    throw new ErrorNormalizacion(ref, `costo invalido: ${costo}`);
  }
  const moneda = crudo.moneda?.toUpperCase() ?? 'PEN';
  if (!/^[A-Z]{3}$/.test(moneda)) throw new ErrorNormalizacion(ref, `moneda invalida: ${moneda}`);

  const etiquetas = [
    ...new Set((crudo.etiquetas ?? []).map(normalizarEtiqueta).filter((e) => e.length > 0)),
  ]
    .filter((e) => e.length <= 50)
    .slice(0, 10);

  return {
    fuenteExternaRef: ref,
    titulo,
    tipo: crudo.tipo ?? 'OTRO',
    descripcion,
    organizador,
    modalidad: modalidad(crudo),
    sede: texto(crudo.lugar, 200),
    ciudad: texto(crudo.ciudad, 100),
    // pais es obligatorio en la tabla; un evento solo en linea no tiene uno.
    pais: texto(crudo.pais, 100) ?? (crudo.online && !crudo.lugar ? 'En linea' : 'Sin especificar'),
    fechaInicio,
    fechaFin,
    inscripcionCierra,
    costo,
    moneda,
    urlOficial: url(crudo.url),
    aficheUrl: url(crudo.imagenUrl),
    otorgaCertificado: crudo.otorgaCertificado ?? false,
    premio: texto(crudo.premio, 300),
    requiereViaje: crudo.requiereViaje ?? false,
    etiquetas,
  };
}

/** JSON con las claves ordenadas: el mismo contenido da el mismo hash. */
function canonico(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(canonico).join(',')}]`;
  if (valor !== null && typeof valor === 'object') {
    const entradas = Object.entries(valor)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entradas.map(([k, v]) => `${JSON.stringify(k)}:${canonico(v)}`).join(',')}}`;
  }
  return JSON.stringify(valor);
}

/** SHA-256 del contenido de origen (el EventoCrudo), para saltar lo que no cambio. */
export function hashContenido(crudo: EventoCrudo): string {
  return createHash('sha256').update(canonico(crudo)).digest('hex');
}
