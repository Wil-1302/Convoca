/**
 * Copia exacta de apps/api/src/lib/texto.ts: el agregador debe guardar las etiquetas
 * igual que la API. test/texto.test.ts falla si las dos versiones divergen.
 */
export function normalizarEtiqueta(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
