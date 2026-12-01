import type { TipoEvento } from './generated/prisma/enums.js';

/**
 * Lo que entrega una fuente, ya extraido de su formato (JSON, RSS, iCal, HTML) pero
 * todavia sin las reglas de Convoca. normalizar.ts lo convierte a una fila de eventos.
 * Todo lo especifico de un sitio (rutas, formatos de fecha, nombres de campos) se
 * resuelve en su archivo de src/fuentes/ y no sale de ahi.
 */
export interface EventoCrudo {
  /** Id estable del evento en el origen: con la fuente, la clave de idempotencia. */
  ref: string;
  titulo: string;
  tipo?: TipoEvento | null;
  descripcion?: string | null;
  organizador?: string | null;
  url?: string | null;
  imagenUrl?: string | null;
  /** "YYYY-MM-DD" (un dia en Lima) o fecha y hora ISO 8601 con zona. */
  inicio: string;
  fin?: string | null;
  cierreInscripcion?: string | null;
  /** Se puede participar en linea. */
  online: boolean;
  /** Lugar fisico, si lo hay. Con online = true y lugar, es hibrido. */
  lugar?: string | null;
  ciudad?: string | null;
  pais?: string | null;
  costo?: number | null;
  moneda?: string | null;
  premio?: string | null;
  otorgaCertificado?: boolean | null;
  requiereViaje?: boolean | null;
  /** Texto libre; se normalizan igual que en la API. */
  etiquetas?: string[];
}

export interface Fuente {
  codigo: string;
  nombre: string;
  obtener(): Promise<EventoCrudo[]>;
}
