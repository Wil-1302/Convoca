import { describe, expect, it } from 'vitest';
import {
  calcularInsignias,
  mesesDe,
  promocionDe,
  diasDeEspera,
  semaforoDeEspera,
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

describe('mesesDe', () => {
  it('lista los meses que toca el periodo', () => {
    expect(mesesDe({ codigo: '2026-II', desde: '2026-08-17', hasta: '2026-12-18' })).toEqual([
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
  });

  it('un periodo puede cruzar de anio', () => {
    expect(mesesDe({ codigo: 'V', desde: '2026-12-20', hasta: '2027-02-10' })).toEqual([
      '2026-12',
      '2027-01',
      '2027-02',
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
  // Martes 1 de diciembre, 10:00 en Lima.
  const desde = new Date('2026-12-01T15:00:00Z');
  const a = (iso: string) => new Date(iso);

  it('por dias habiles: verde hasta 2, ambar de 3 a 5, rojo desde 6', () => {
    expect(semaforoDeEspera(desde, a('2026-12-01T23:00:00Z'))).toBe('verde'); // mismo dia
    expect(semaforoDeEspera(desde, a('2026-12-03T20:00:00Z'))).toBe('verde'); // jue: 2
    expect(semaforoDeEspera(desde, a('2026-12-04T14:00:00Z'))).toBe('ambar'); // vie: 3
    expect(semaforoDeEspera(desde, a('2026-12-06T20:00:00Z'))).toBe('ambar'); // dom: sigue 3
    expect(semaforoDeEspera(desde, a('2026-12-08T14:00:00Z'))).toBe('ambar'); // mar: 5
    expect(semaforoDeEspera(desde, a('2026-12-09T14:00:00Z'))).toBe('rojo'); // mie: 6
  });
});

describe('diasDeEspera', () => {
  const lima = (fecha: string, hora = '12:00') => new Date(`${fecha}T${hora}:00-05:00`);

  it('cuenta lunes a viernes despues del dia en que llego, en hora de Lima', () => {
    expect(diasDeEspera(lima('2026-12-11'), lima('2026-12-11', '23:59'))).toBe(0); // vie
    expect(diasDeEspera(lima('2026-12-11'), lima('2026-12-12'))).toBe(0); // sab
    expect(diasDeEspera(lima('2026-12-11'), lima('2026-12-13'))).toBe(0); // dom
    expect(diasDeEspera(lima('2026-12-11'), lima('2026-12-14', '00:01'))).toBe(1); // lun
    expect(diasDeEspera(lima('2026-12-12'), lima('2026-12-14'))).toBe(1); // llego sabado
    expect(diasDeEspera(lima('2026-12-07'), lima('2026-12-21'))).toBe(10); // dos semanas
    expect(diasDeEspera(lima('2026-12-07'), lima('2026-12-27'))).toBe(14); // casi tres
  });

  it('el dia cambia a medianoche de Lima, no de UTC', () => {
    // Lunes 23:30 en Lima ya es martes en UTC: sigue siendo el mismo dia.
    expect(diasDeEspera(lima('2026-12-14', '08:00'), lima('2026-12-14', '23:30'))).toBe(0);
  });

  it('nunca negativo', () => {
    expect(diasDeEspera(lima('2026-12-14'), lima('2026-12-10'))).toBe(0);
  });
});

describe('calcularInsignias', () => {
  const p = (tipo: Participacion['tipo'], fecha: string): Participacion => ({
    tipo,
    fecha,
    semestre: fecha < '2026-08-01' ? '2026-I' : '2026-II',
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
