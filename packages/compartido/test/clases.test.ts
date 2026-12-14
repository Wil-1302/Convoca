import { describe, expect, it } from 'vitest';
import { muestraClasesAfectadas } from '../src/clases.js';

describe('muestraClasesAfectadas', () => {
  it('solo si el tipo pide fechas o la solicitud va a un evento', () => {
    expect(muestraClasesAfectadas({ pideFechas: true }, { evento: null })).toBe(true);
    expect(muestraClasesAfectadas({ pideFechas: false }, { evento: { id: 1 } })).toBe(true);
    // Un tramite sin fechas (practicas, apoyo sin evento): ni el panel ni el aviso.
    expect(muestraClasesAfectadas({ pideFechas: false }, { evento: null })).toBe(false);
  });
});
