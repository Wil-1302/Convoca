/**
 * Forma canonica de una etiqueta: minusculas, sin tildes ni dieresis, espacios
 * simples. "  Inteligencia  ARTIFICIAL " y "inteligencia artificial" son la misma.
 * La n con tilde tambien se reduce a n ("Mineria" y "Minería" coinciden).
 */
export function normalizarEtiqueta(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
