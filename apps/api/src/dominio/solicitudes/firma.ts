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
}

/** Serializacion canonica: mismas claves, mismo orden, siempre. */
export function contenidoCanonico(c: ContenidoFirma): string {
  return JSON.stringify([
    c.solicitudId,
    c.paso,
    c.aprobadorId,
    c.decision,
    c.comentario,
    c.firmadaEn.toISOString(),
  ]);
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
