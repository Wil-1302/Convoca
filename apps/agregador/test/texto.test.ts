import { describe, expect, it } from 'vitest';
import { normalizarEtiqueta as deLaApi } from '../../api/src/lib/texto.js';
import { normalizarEtiqueta } from '../src/texto.js';

describe('normalizarEtiqueta', () => {
  it('da exactamente lo mismo que la API', () => {
    const muestras = [
      'Inteligencia Artificial',
      '  MINERÍA  ',
      'Ñandú',
      'Diseño   UX/UI',
      'Ciberseguridad\ty Redes',
      'Über-Programación 2026',
    ];
    for (const muestra of muestras) expect(normalizarEtiqueta(muestra)).toBe(deLaApi(muestra));
  });
});
