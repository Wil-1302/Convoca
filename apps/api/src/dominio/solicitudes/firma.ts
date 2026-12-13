/**
 * Firma encadenada de las decisiones de una solicitud. Cada fila de aprobaciones guarda
 *
 *   hashFirma = sha256(hashFirma de la fila anterior de la misma solicitud + contenido)
 *
 * donde el contenido es la decision serializada de forma canonica (claves en orden fijo,
 * fechas en ISO). Alterar o quitar una fila cambia su hash y rompe todas las siguientes:
 * `verificarCadena` lo detecta. La primera fila encadena contra HASH_INICIAL.
 */
import { createHash } from 'node:crypto';
import type { Decision } from '@convoca/compartido';

export const HASH_INICIAL = '0'.repeat(64);

export interface ContenidoFirma {
  solicitudId: number;
  paso: number;
  /** null: la firmo el sistema (paso opcional omitido). */
  aprobadorId: number | null;
  decision: Decision;
  comentario: string | null;
  firmadaEn: Date;
  /** Al observar: las claves de los campos a corregir. Vacio (o ausente) si no hay. */
  camposObservados?: readonly string[];
  /**
   * Al aprobar con monto: "1234.50" o el Decimal de Prisma (se firma con dos decimales).
   * null o ausente si no hay.
   */
  montoAprobado?: string | { toFixed(digitos: number): string } | null;
}

/**
 * Serializacion canonica: mismas claves, mismo orden, siempre. Los campos observados y el
 * monto se agregan al final solo si los hay: asi las firmas anteriores a ellos (y las que
 * no los llevan) conservan exactamente su contenido y su hash.
 */
export function contenidoCanonico(c: ContenidoFirma): string {
  const base: unknown[] = [
    c.solicitudId,
    c.paso,
    c.aprobadorId,
    c.decision,
    c.comentario,
    c.firmadaEn.toISOString(),
  ];
  const campos = c.camposObservados ?? [];
  if (campos.length > 0) base.push({ campos: [...campos] });
  if (c.montoAprobado != null) {
    const monto = c.montoAprobado;
    base.push({ monto: typeof monto === 'string' ? Number(monto).toFixed(2) : monto.toFixed(2) });
  }
  return JSON.stringify(base);
}

export function calcularHashFirma(hashAnterior: string | null, contenido: ContenidoFirma): string {
  return createHash('sha256')
    .update(hashAnterior ?? HASH_INICIAL)
    .update(contenidoCanonico(contenido))
    .digest('hex');
}

/**
 * Recorre las filas en el orden en que se insertaron y devuelve el indice de la primera
 * cuyo hash no corresponde, o null si la cadena esta intacta.
 */
export function verificarCadena(filas: (ContenidoFirma & { hashFirma: string })[]): number | null {
  let anterior: string | null = null;
  for (const [indice, fila] of filas.entries()) {
    if (calcularHashFirma(anterior, fila) !== fila.hashFirma) return indice;
    anterior = fila.hashFirma;
  }
  return null;
}
