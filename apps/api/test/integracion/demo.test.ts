import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { env } from '../../src/config/env.js';
import { desconectarPrisma } from '../../src/lib/prisma.js';
import { appDePruebas, crearUsuario, limpiarBase, tokenPara } from './ayudantes.js';

/** La version de demostracion: el registro, la recuperacion y la carga del padron, cerrados. */
const app = appDePruebas();
let tokenAdmin = '';

beforeAll(async () => {
  await limpiarBase();
  tokenAdmin = await tokenPara(await crearUsuario(['ADMIN']));
});
afterEach(() => {
  env.CONVOCA_DEMO = false;
});
afterAll(desconectarPrisma);

describe('modo demo', () => {
  it('/api/ajustes dice si es la demo, sin sesion', async () => {
    expect((await request(app).get('/api/ajustes')).body).toEqual({
      data: { demo: false, correo: false },
    });
    env.CONVOCA_DEMO = true;
    const res = await request(app).get('/api/ajustes');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { demo: true, correo: false } });
  });

  it('cierra el registro y la recuperacion de contrasena con 403 CERRADO_EN_DEMO', async () => {
    env.CONVOCA_DEMO = true;
    const correo = { correo: 'alguien@undac.edu.pe' };
    for (const ruta of [
      '/api/auth/registro/codigo',
      '/api/auth/registro/sin-correo/verificar',
      '/api/auth/recuperacion/codigo',
    ]) {
      const res = await request(app).post(ruta).send(correo);
      expect(res.status, ruta).toBe(403);
      expect(res.body.error.codigo, ruta).toBe('CERRADO_EN_DEMO');
    }
  });

  it('no crea cuentas de personal (sus cuentas son fijas)', async () => {
    env.CONVOCA_DEMO = true;
    const res = await request(app)
      .post('/api/usuarios')
      .set('Authorization', tokenAdmin)
      .send({
        email: 'nuevo@convoca.test',
        nombres: 'Ana',
        apellidos: 'Rojas',
        roles: ['DOCENTE'],
        password: 'una-clave-muy-larga',
      });
    expect(res.body.error?.codigo).toBe('CERRADO_EN_DEMO');
  });

  it('no deja importar un padron', async () => {
    env.CONVOCA_DEMO = true;
    const res = await request(app)
      .post('/api/padron/importar')
      .set('Authorization', tokenAdmin)
      .send({ filas: [{ apellidoPaterno: 'Quispe', nombres: 'Ana', anioIngreso: 2024 }] });
    expect(res.body.error?.codigo).toBe('CERRADO_EN_DEMO');
  });
});
