import { describe, expect, it } from 'vitest';
import { ErrorNormalizacion, hashContenido, normalizar } from '../src/normalizar.js';
import type { EventoCrudo } from '../src/tipos.js';

const fuente = { nombre: 'Fuente de prueba' };
const base: EventoCrudo = {
  ref: '42',
  titulo: '  Hackaton   Andina  ',
  inicio: '2027-03-01',
  fin: '2027-03-03',
  online: true,
};

describe('normalizar', () => {
  it('un dia suelto es un dia en Lima: inicio 00:00 y fin 23:59:59.999', () => {
    const e = normalizar(base, fuente);
    expect(e.fechaInicio.toISOString()).toBe('2027-03-01T05:00:00.000Z');
    expect(e.fechaFin.toISOString()).toBe('2027-03-04T04:59:59.999Z');
    expect(e.titulo).toBe('Hackaton Andina');
  });

  it('sin fin, dura el dia de inicio; una fecha con zona se respeta', () => {
    expect(normalizar({ ...base, fin: null }, fuente).fechaFin.toISOString()).toBe(
      '2027-03-02T04:59:59.999Z',
    );
    const conHora = normalizar({ ...base, inicio: '2027-03-01T09:00:00-05:00' }, fuente);
    expect(conHora.fechaInicio.toISOString()).toBe('2027-03-01T14:00:00.000Z');
  });

  it('modalidad: en linea, hibrido o presencial', () => {
    expect(normalizar(base, fuente).modalidad).toBe('VIRTUAL');
    expect(normalizar({ ...base, lugar: 'Santa Clara' }, fuente)).toMatchObject({
      modalidad: 'HIBRIDO',
      sede: 'Santa Clara',
    });
    expect(normalizar({ ...base, online: false, lugar: 'UNDAC' }, fuente).modalidad).toBe(
      'PRESENCIAL',
    );
  });

  it('completa lo obligatorio que falta', () => {
    const e = normalizar(base, fuente);
    expect(e).toMatchObject({
      tipo: 'OTRO',
      organizador: 'Fuente de prueba',
      descripcion: 'Hackaton Andina. Publicado por Fuente de prueba.',
      pais: 'En linea',
      moneda: 'PEN',
      costo: null,
      otorgaCertificado: false,
      requiereViaje: false,
    });
  });

  it('recorta a la longitud de las columnas', () => {
    const e = normalizar({ ...base, titulo: 'x'.repeat(250), premio: 'p'.repeat(400) }, fuente);
    expect(e.titulo).toHaveLength(200);
    expect(e.premio).toHaveLength(300);
  });

  it('etiquetas en minuscula, sin tildes, sin repetir y como maximo 10', () => {
    const etiquetas = [
      'Minería',
      'MINERIA',
      'Inteligencia  Artificial',
      ' ',
      ...'abcdefghij'.split(''),
    ];
    const e = normalizar({ ...base, etiquetas }, fuente);
    expect(e.etiquetas.slice(0, 2)).toEqual(['mineria', 'inteligencia artificial']);
    expect(e.etiquetas).toHaveLength(10);
  });

  it('URLs: completa "//" con https y descarta lo que no es http(s)', () => {
    const e = normalizar(
      { ...base, url: 'javascript:alert(1)', imagenUrl: '//cdn.ej.org/a.png' },
      fuente,
    );
    expect(e.urlOficial).toBeNull();
    expect(e.aficheUrl).toBe('https://cdn.ej.org/a.png');
  });

  it('un cierre posterior al inicio se descarta (se cierra al empezar)', () => {
    expect(
      normalizar({ ...base, cierreInscripcion: '2027-03-02' }, fuente).inscripcionCierra,
    ).toBeNull();
    expect(
      normalizar(
        { ...base, cierreInscripcion: '2027-02-20' },
        fuente,
      ).inscripcionCierra?.toISOString(),
    ).toBe('2027-02-21T04:59:59.999Z');
  });

  it.each<[string, Partial<EventoCrudo>]>([
    ['fecha ilegible', { inicio: 'Dec 2026 maybe' }],
    ['fecha y hora sin zona', { inicio: '2027-03-01T09:00:00' }],
    ['fin antes del inicio', { fin: '2027-02-01' }],
    ['sin titulo', { titulo: '   ' }],
    ['costo negativo', { costo: -5 }],
  ])('rechaza: %s', (_caso, cambios) => {
    expect(() => normalizar({ ...base, ...cambios }, fuente)).toThrow(ErrorNormalizacion);
  });
});

describe('hashContenido', () => {
  it('no depende del orden de las claves y cambia si cambia el contenido', () => {
    const a = hashContenido({ ref: '1', titulo: 'A', inicio: '2027-01-01', online: true });
    const b = hashContenido({ online: true, inicio: '2027-01-01', titulo: 'A', ref: '1' });
    const c = hashContenido({ ref: '1', titulo: 'A', inicio: '2027-01-02', online: true });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });
});
