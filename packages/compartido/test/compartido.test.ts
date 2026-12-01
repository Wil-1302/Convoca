import { describe, expect, it } from 'vitest';
import {
  EstadoSolicitud,
  crearEventoSchema,
  normalizarEtiqueta,
  validadorDeDatos,
  type Campo,
} from '../src/index.js';

describe('normalizarEtiqueta', () => {
  it.each([
    ['Inteligencia Artificial', 'inteligencia artificial'],
    ['  MINERÍA  ', 'mineria'],
    ['Ñandú', 'nandu'],
    ['Diseño   UX/UI', 'diseno ux/ui'],
    ['Ciberseguridad\ty Redes', 'ciberseguridad y redes'],
  ])('%s -> %s', (entrada, esperado) => {
    expect(normalizarEtiqueta(entrada)).toBe(esperado);
  });
});

describe('enums', () => {
  it('salen del schema de Prisma', () => {
    expect(Object.keys(EstadoSolicitud)).toEqual([
      'BORRADOR',
      'ENVIADA',
      'EN_REVISION',
      'OBSERVADA',
      'RECHAZADA',
      'APROBADA',
      'EN_CURSO',
      'CERRADA',
    ]);
  });
});

describe('crearEventoSchema', () => {
  it('normaliza etiquetas y valida las fechas', () => {
    const base = {
      titulo: 'Hackaton',
      tipo: 'HACKATON',
      descripcion: 'x',
      organizador: 'y',
      modalidad: 'VIRTUAL',
      fechaInicio: '2027-03-10T13:00:00Z',
      fechaFin: '2027-03-11T13:00:00Z',
    };
    expect(crearEventoSchema.parse({ ...base, etiquetas: ['IA', 'ia'] }).etiquetas).toEqual(['ia']);
    expect(crearEventoSchema.safeParse({ ...base, fechaFin: '2027-03-09T00:00:00Z' }).success).toBe(
      false,
    );
  });
});

describe('validadorDeDatos', () => {
  const campos: Campo[] = [
    {
      clave: 'motivo',
      etiqueta: 'Motivo',
      tipo: 'seleccion',
      obligatorio: true,
      opciones: [{ valor: 'SALUD', etiqueta: 'Salud' }],
    },
    { clave: 'desde', etiqueta: 'Desde', tipo: 'fecha', obligatorio: true },
    { clave: 'detalle', etiqueta: 'Detalle', tipo: 'texto', obligatorio: false },
    { clave: 'sustento', etiqueta: 'Sustento', tipo: 'archivo', obligatorio: false },
  ];
  const validador = validadorDeDatos(campos);

  it('acepta respuestas completas y opcionales ausentes', () => {
    expect(validador.safeParse({ motivo: 'SALUD', desde: '2027-01-01' }).success).toBe(true);
  });

  it.each([
    ['falta un obligatorio', { motivo: 'SALUD' }],
    ['opcion inexistente', { motivo: 'OTRA', desde: '2027-01-01' }],
    ['fecha invalida', { motivo: 'SALUD', desde: 'ayer' }],
    ['clave desconocida', { motivo: 'SALUD', desde: '2027-01-01', extra: 1 }],
    ['texto vacio', { motivo: 'SALUD', desde: '2027-01-01', detalle: '   ' }],
    ['archivo que no es un id', { motivo: 'SALUD', desde: '2027-01-01', sustento: 'x.pdf' }],
  ])('rechaza: %s', (_caso, datos) => {
    expect(validador.safeParse(datos).success).toBe(false);
  });
});
