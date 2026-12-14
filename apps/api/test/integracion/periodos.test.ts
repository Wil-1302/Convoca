import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { desconectarPrisma, prisma } from '../../src/lib/prisma.js';
import { appDePruebas, crearUsuario, limpiarBase, tokenPara } from './ayudantes.js';

/** /api/periodos: los periodos academicos como datos, para ADMIN y DIRECTOR. */
const app = appDePruebas();
let admin = '';
let director = '';
let tutor = '';

const como = (token: string) => ({
  get: (ruta: string) => request(app).get(ruta).set('Authorization', token),
  post: (ruta: string, cuerpo: object) =>
    request(app).post(ruta).set('Authorization', token).send(cuerpo),
  put: (ruta: string, cuerpo: object) =>
    request(app).put(ruta).set('Authorization', token).send(cuerpo),
  delete: (ruta: string) => request(app).delete(ruta).set('Authorization', token),
});

beforeAll(async () => {
  await limpiarBase();
  admin = await tokenPara(await crearUsuario(['ADMIN']));
  director = await tokenPara(await crearUsuario(['DIRECTOR']));
  tutor = await tokenPara(await crearUsuario(['TUTOR']));
});

afterAll(desconectarPrisma);

describe('/api/periodos', () => {
  it('solo ADMIN y DIRECTOR', async () => {
    expect((await como(tutor).get('/api/periodos')).status).toBe(403);
    expect((await request(app).get('/api/periodos')).status).toBe(401);
    expect((await como(director).get('/api/periodos')).status).toBe(200);
  });

  it('crea, lista del mas reciente al mas antiguo, edita y borra', async () => {
    const i = await como(admin).post('/api/periodos', {
      nombre: '26A',
      inicio: '2026-03-16',
      fin: '2026-07-31',
    });
    expect(i.status).toBe(201);
    const ii = await como(director).post('/api/periodos', {
      nombre: '26b',
      inicio: '2026-08-17',
      fin: '2026-12-18',
    });
    // Se guarda en mayusculas, como en e-UNDAC.
    expect(ii.body.data).toMatchObject({ nombre: '26B', inicio: '2026-08-17' });
    const lista = (await como(admin).get('/api/periodos')).body.data as { nombre: string }[];
    expect(lista.map((p) => p.nombre)).toEqual(['26B', '26A']);

    const id = (ii.body.data as { id: number }).id;
    const editado = await como(admin).put(`/api/periodos/${id}`, {
      nombre: '26B',
      inicio: '2026-08-17',
      fin: '2026-12-23',
    });
    expect(editado.body.data).toMatchObject({ fin: '2026-12-23' });
    const borrado = await como(admin).delete(`/api/periodos/${id}`);
    expect((borrado.body.data as unknown[]).length).toBe(1);
    expect((await como(admin).delete(`/api/periodos/${id}`)).status).toBe(404);
  });

  it('no se solapan, no repiten nombre y terminan despues de empezar', async () => {
    const solapado = await como(admin).post('/api/periodos', {
      nombre: '27A',
      inicio: '2026-07-01',
      fin: '2026-08-10',
    });
    expect(solapado.status).toBe(409);
    expect(solapado.body.error.codigo).toBe('PERIODO_SOLAPADO');
    const repetido = await como(admin).post('/api/periodos', {
      nombre: '26A',
      inicio: '2027-03-01',
      fin: '2027-07-01',
    });
    expect(repetido.body.error.codigo).toBe('PERIODO_DUPLICADO');
    const alReves = await como(admin).post('/api/periodos', {
      nombre: '27A',
      inicio: '2027-07-01',
      fin: '2027-03-01',
    });
    expect(alReves.status).toBe(400);
    for (const nombre of ['2027-I', 'Verano', '27C', '2027A']) {
      const mal = await como(admin).post('/api/periodos', {
        nombre,
        inicio: '2027-03-01',
        fin: '2027-07-01',
      });
      expect(mal.status, nombre).toBe(400);
    }
    expect(await prisma.periodoAcademico.count()).toBe(1);
  });
});
