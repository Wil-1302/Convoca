import { describe, expect, it } from 'vitest';
import {
  calcularInsignias,
  mesesDe,
  promocionDe,
  semaforoDeEspera,
  semestreDe,
  tableroDe,
  type Participacion,
} from '../src/index.js';

describe('tableroDe', () => {
  it.each([
    [['ESTUDIANTE'], 'estudiante'],
    [['TUTOR'], 'firmante'],
    [['DOCENTE', 'ESTUDIANTE'], 'firmante'],
    [['DIRECTOR'], 'direccion'],
    [['TUTOR', 'DECANO'], 'direccion'],
    [['PROMOTOR'], 'comunidad'],
  ] as const)('%j -> %s', (roles, esperado) => {
    expect(tableroDe(roles)).toBe(esperado);
  });
});

describe('semestreDe', () => {
  it('enero a julio es el I y agosto a diciembre el II', () => {
    expect(semestreDe('2026-07-31')).toEqual({
      codigo: '2026-I',
      desde: '2026-01-01',
      hasta: '2026-07-31',
    });
    expect(semestreDe('2026-08-01').codigo).toBe('2026-II');
    expect(semestreDe('2026-12-31').hasta).toBe('2026-12-31');
  });

  it('lista los meses del semestre', () => {
    expect(mesesDe(semestreDe('2026-10-10'))).toEqual([
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
  });
});

describe('promocionDe', () => {
  it('toma el anio de ingreso del codigo', () => {
    expect(promocionDe('2021100045')).toBe('2021');
    expect(promocionDe('A123')).toBeNull();
    expect(promocionDe(null)).toBeNull();
  });
});

describe('semaforoDeEspera', () => {
  const desde = new Date('2026-12-01T10:00:00Z');
  const vence = new Date('2026-12-05T10:00:00Z');
  const a = (iso: string) => new Date(iso);

  it('con plazo: verde, ambar desde la mitad, rojo al vencer', () => {
    expect(semaforoDeEspera(desde, vence, a('2026-12-02T10:00:00Z'))).toBe('verde');
    expect(semaforoDeEspera(desde, vence, a('2026-12-03T10:00:00Z'))).toBe('ambar');
    expect(semaforoDeEspera(desde, vence, a('2026-12-05T10:00:00Z'))).toBe('rojo');
  });

  it('sin plazo: ambar a los 2 dias y rojo a los 5', () => {
    expect(semaforoDeEspera(desde, null, a('2026-12-02T09:00:00Z'))).toBe('verde');
    expect(semaforoDeEspera(desde, null, a('2026-12-03T10:00:00Z'))).toBe('ambar');
    expect(semaforoDeEspera(desde, null, a('2026-12-06T10:00:00Z'))).toBe('rojo');
  });
});

describe('calcularInsignias', () => {
  const p = (tipo: Participacion['tipo'], fecha: string): Participacion => ({
    tipo,
    fecha,
    semestre: semestreDe(fecha.slice(0, 10)).codigo,
  });

  it('sin participaciones no hay ninguna', () => {
    expect(calcularInsignias([]).map((i) => [i.clave, i.obtenidaEn, i.avance])).toEqual([
      ['PRIMER_HACKATON', null, 0],
      ['PRIMER_CONGRESO', null, 0],
      ['TRES_EN_SEMESTRE', null, 0],
    ]);
  });

  it('cada "primer" se obtiene en la fecha del primero de su tipo', () => {
    const [hackaton, congreso] = calcularInsignias([
      p('CONGRESO', '2026-10-01T00:00:00Z'),
      p('CONCURSO', '2026-09-01T00:00:00Z'),
      p('HACKATON', '2026-08-15T00:00:00Z'),
    ]);
    expect(hackaton?.obtenidaEn).toBe('2026-08-15T00:00:00Z');
    expect(congreso?.obtenidaEn).toBe('2026-10-01T00:00:00Z');
  });

  it('tres en un semestre cuenta por semestre, no en total', () => {
    const repartidas = calcularInsignias([
      p('HACKATON', '2026-03-01T00:00:00Z'),
      p('HACKATON', '2026-09-01T00:00:00Z'),
      p('TALLER', '2026-10-01T00:00:00Z'),
    ]);
    expect(repartidas[2]).toMatchObject({ obtenidaEn: null, avance: 2, meta: 3 });

    const juntas = calcularInsignias([
      p('HACKATON', '2026-09-01T00:00:00Z'),
      p('TALLER', '2026-10-01T00:00:00Z'),
      p('FERIA', '2026-11-20T00:00:00Z'),
    ]);
    expect(juntas[2]).toMatchObject({ obtenidaEn: '2026-11-20T00:00:00Z', avance: 3 });
  });
});
