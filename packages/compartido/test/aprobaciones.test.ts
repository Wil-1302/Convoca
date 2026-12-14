import { describe, expect, it } from 'vitest';
import { camposObservables, decisionSchema, type TipoTramitePublico } from '../src/index.js';

const apoyo: TipoTramitePublico = {
  codigo: 'APOYO',
  nombre: 'Apoyo',
  descripcion: '-',
  esquemaCampos: [
    { clave: 'justificacion', etiqueta: 'Justificacion', tipo: 'texto', obligatorio: true },
    { clave: 'cotizacion', etiqueta: 'Cotizacion', tipo: 'archivo', obligatorio: true },
  ],
  requiereEvento: false,
  pideFechas: false,
  esGrupal: true,
  permiteMonto: true,
  generaConstancia: false,
  tiposEvento: [],
  pasos: [{ orden: 1, rolAprobador: 'DIRECTOR', obligatorio: true, diasLimite: 5 }],
};

describe('camposObservables', () => {
  it('las columnas que usa el tipo, los participantes y cada campo, con su paso', () => {
    expect(camposObservables(apoyo).map((c) => [c.clave, c.paso])).toEqual([
      ['montoSolicitado', 'datos'],
      ['participantes', 'participantes'],
      ['justificacion', 'datos'],
      ['cotizacion', 'documentos'],
    ]);
  });

  it('evento, docente y fechas solo si el tipo los pide', () => {
    const claves = camposObservables({
      ...apoyo,
      requiereEvento: true,
      pideFechas: true,
      permiteMonto: false,
      esGrupal: false,
      esquemaCampos: [],
      pasos: [{ orden: 1, rolAprobador: 'TUTOR', obligatorio: true, diasLimite: 3 }],
    }).map((c) => c.clave);
    expect(claves).toEqual(['eventoId', 'docenteResponsableId', 'fechaSalida', 'fechaRetorno']);
  });
});

describe('decisionSchema', () => {
  it('campos solo al observar y monto solo al aprobar', () => {
    expect(
      decisionSchema.safeParse({
        accion: 'OBSERVAR',
        comentario: 'Falta la cotizacion',
        camposObservados: ['cotizacion'],
      }).success,
    ).toBe(true);
    expect(
      decisionSchema.safeParse({ accion: 'APROBAR', camposObservados: ['cotizacion'] }).success,
    ).toBe(false);
    expect(decisionSchema.safeParse({ accion: 'APROBAR', montoAprobado: 640.5 }).success).toBe(
      true,
    );
    expect(
      decisionSchema.safeParse({ accion: 'OBSERVAR', comentario: 'x', montoAprobado: 10 }).success,
    ).toBe(false);
  });

  it('observar exige al menos un campo marcado', () => {
    const sinCampos = decisionSchema.safeParse({ accion: 'OBSERVAR', comentario: 'Corrige' });
    expect(sinCampos.success).toBe(false);
    expect(sinCampos.error?.issues.map((i) => i.path.join('.'))).toEqual(['camposObservados']);
    expect(
      decisionSchema.safeParse({ accion: 'OBSERVAR', comentario: 'x', camposObservados: [] })
        .success,
    ).toBe(false);
    // Rechazar no marca campos.
    expect(decisionSchema.safeParse({ accion: 'RECHAZAR', comentario: 'No procede' }).success).toBe(
      true,
    );
  });

  it('el monto es positivo y con dos decimales como mucho; los campos no se repiten', () => {
    expect(decisionSchema.safeParse({ accion: 'APROBAR', montoAprobado: 0 }).success).toBe(false);
    expect(decisionSchema.safeParse({ accion: 'APROBAR', montoAprobado: 10.123 }).success).toBe(
      false,
    );
    expect(
      decisionSchema.safeParse({
        accion: 'OBSERVAR',
        comentario: 'x',
        camposObservados: ['a', 'a'],
      }).success,
    ).toBe(false);
  });
});
