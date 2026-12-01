import { describe, expect, it } from 'vitest';
import { crearFuenteDevpost, parsearPeriodo } from '../src/fuentes/devpost.js';
import { clienteDeFixtures, respuestasDevpost, urlDevpost } from './ayudantes.js';

describe('parsearPeriodo (los cuatro formatos vistos en Devpost)', () => {
  it.each([
    ['Dec 19, 2026 - Jan 18, 2027', '2026-12-19', '2027-01-18'],
    ['Jan 25 - Feb 11, 2027', '2027-01-25', '2027-02-11'],
    ['Feb 02 - 04, 2027', '2027-02-02', '2027-02-04'],
    ['Dec 31, 2026', '2026-12-31', '2026-12-31'],
    ['Dec 28 - Jan 05, 2027', '2026-12-28', '2027-01-05'], // cruza el anio sin decirlo
  ])('%s', (texto, inicio, fin) => {
    expect(parsearPeriodo(texto)).toEqual({ inicio, fin });
  });

  it('devuelve null si no reconoce el formato', () => {
    expect(parsearPeriodo('Coming soon')).toBeNull();
    expect(parsearPeriodo('Foo 12, 2026')).toBeNull();
  });
});

describe('fuente devpost (con respuestas guardadas)', () => {
  it('pagina hasta quedarse sin resultados, en upcoming y open', async () => {
    const http = clienteDeFixtures(respuestasDevpost());
    await crearFuenteDevpost(http, {}).obtener();
    expect(http.pedidas).toEqual([
      urlDevpost('upcoming', 1),
      urlDevpost('upcoming', 2),
      urlDevpost('upcoming', 3),
      urlDevpost('open', 1),
      urlDevpost('open', 2),
    ]);
  });

  it('respeta maxPaginas de la config', async () => {
    const http = clienteDeFixtures(respuestasDevpost());
    await crearFuenteDevpost(http, { estados: ['upcoming'], maxPaginas: 1 }).obtener();
    expect(http.pedidas).toEqual([urlDevpost('upcoming', 1)]);
  });

  it('se queda con lo alcanzable desde Peru: en linea o hibrido, no presencial afuera', async () => {
    const crudos = await crearFuenteDevpost(clienteDeFixtures(respuestasDevpost()), {}).obtener();
    expect(crudos).toHaveLength(24); // 27 en las paginas, menos Brighton, Tully y Toronto
    expect(crudos.every((c) => c.online)).toBe(true);
    expect(crudos.map((c) => c.ref)).not.toContain('31655'); // Brighton
  });

  it('extrae los campos de un hackaton real', async () => {
    const crudos = await crearFuenteDevpost(clienteDeFixtures(respuestasDevpost()), {}).obtener();
    expect(crudos.find((c) => c.ref === '30455')).toMatchObject({
      titulo: 'Cosmo Hacks 2026',
      tipo: 'HACKATON',
      organizador: 'Cosmo Hacks',
      url: 'https://cosmohacks.devpost.com/',
      inicio: '2026-12-19',
      fin: '2027-01-18',
      online: true,
      lugar: null,
      costo: 0,
      moneda: 'USD',
      premio: '$147,105 en premios',
      etiquetas: ['para principiantes', 'educacion'], // "Open Ended" no se importa
    });
    expect(crudos.find((c) => c.ref === '30463')).toMatchObject({
      online: true,
      lugar: 'Santa Clara Convention Center', // "+ Online": hibrido
    });
  });
});
