import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { descifrar } from '../../src/lib/cifrado.js';
import { desconectarPrisma, prisma } from '../../src/lib/prisma.js';
import { appDePruebas, crearUsuario, limpiarBase, tokenPara } from './ayudantes.js';

const app = appDePruebas();
const CLAVE_APP = 'abcd efgh ijkl mnop';

let token: string;
const comoAdmin = (r: request.Test) => r.set('Authorization', token);
const guardar = (datos: object) =>
  comoAdmin(request(app).put('/api/ajustes/correo')).send({
    host: 'smtp.gmail.com',
    puerto: 587,
    seguro: false,
    usuario: 'convoca.efpisc@gmail.com',
    remitente: 'Convoca EFPISC <convoca.efpisc@gmail.com>',
    ...datos,
  });
const probar = (para = 'admin@undac.edu.pe') =>
  comoAdmin(request(app).post('/api/ajustes/correo/prueba')).send({ para });
const ajustes = async () =>
  (await request(app).get('/api/ajustes')).body.data as {
    correo: boolean;
  };

beforeAll(async () => {
  await limpiarBase();
  token = await tokenPara(await crearUsuario(['ADMIN']));
});
afterAll(desconectarPrisma);

describe('el correo se configura desde el panel del admin', () => {
  it('al empezar no hay nada; probar sin guardar no se puede', async () => {
    const res = await comoAdmin(request(app).get('/api/ajustes/correo'));
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.data).toEqual({
      host: null,
      puerto: null,
      seguro: false,
      usuario: null,
      remitente: null,
      tieneContrasena: false,
      probadoEn: null,
      activo: false,
      contactoAgregador: null,
    });
    const prueba = await probar();
    expect(prueba.status).toBe(409);
    expect(prueba.body.error.codigo).toBe('CORREO_SIN_GUARDAR');
  });

  it('la primera vez exige la contrasena de aplicacion', async () => {
    const res = await guardar({});
    expect(res.status).toBe(400);
  });

  it('guarda la contrasena cifrada: nunca vuelve, ni en la auditoria', async () => {
    const res = await guardar({ password: CLAVE_APP });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      host: 'smtp.gmail.com',
      tieneContrasena: true,
      probadoEn: null,
      activo: false,
    });
    expect(JSON.stringify(res.body)).not.toMatch(/abcd|efgh|mnop/);

    const fila = await prisma.configuracion.findUniqueOrThrow({ where: { id: 1 } });
    expect(fila.smtpPasswordCifrada).not.toContain('abcd');
    // Google la muestra en grupos de cuatro: se guarda sin espacios.
    expect(descifrar(fila.smtpPasswordCifrada ?? '')).toBe('abcdefghijklmnop');

    const auditoria = await prisma.auditoria.findMany({
      where: { entidad: 'configuracion' },
      select: { antes: true, despues: true },
    });
    expect(auditoria.length).toBeGreaterThan(0);
    expect(JSON.stringify(auditoria)).not.toContain('smtp_password_cifrada');
    expect(JSON.stringify(auditoria)).not.toContain(fila.smtpPasswordCifrada ?? '-');

    const lectura = await comoAdmin(request(app).get('/api/ajustes/correo'));
    expect(JSON.stringify(lectura.body)).not.toContain(fila.smtpPasswordCifrada ?? '-');
    expect(await ajustes()).toMatchObject({ correo: false });
  });

  it('el correo de prueba lo activa; cambiar un dato lo desactiva hasta probar otra vez', async () => {
    const res = await probar();
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ activo: true });
    expect(res.body.data.probadoEn).not.toBeNull();
    expect(await ajustes()).toMatchObject({ correo: true });

    // Guardar lo mismo sin contrasena no borra la prueba.
    expect((await guardar({})).body.data).toMatchObject({ activo: true, tieneContrasena: true });

    const otro = await guardar({ puerto: 465, seguro: true });
    expect(otro.body.data).toMatchObject({ activo: false, probadoEn: null, tieneContrasena: true });
    expect(await ajustes()).toMatchObject({ correo: false });
    expect((await probar()).body.data).toMatchObject({ activo: true });
  });

  it('valida lo que llega: servidor, puerto y a quien va la prueba', async () => {
    expect((await guardar({ host: 'smtp gmail' })).status).toBe(400);
    expect((await guardar({ puerto: 70000 })).status).toBe(400);
    expect((await probar('no-es-correo')).status).toBe(400);
  });

  it('el contacto del agregador se guarda aparte (vacio: ninguno)', async () => {
    const res = await comoAdmin(request(app).put('/api/ajustes/agregador')).send({
      contacto: 'Eventos@UNDAC.edu.pe',
    });
    expect(res.status).toBe(200);
    expect(res.body.data.contactoAgregador).toBe('eventos@undac.edu.pe');
    const vacio = await comoAdmin(request(app).put('/api/ajustes/agregador')).send({
      contacto: '',
    });
    expect(vacio.body.data.contactoAgregador).toBeNull();
    expect(
      (await comoAdmin(request(app).put('/api/ajustes/agregador')).send({ contacto: 'x' })).status,
    ).toBe(400);
  });

  it('solo un ADMIN lo ve o lo cambia', async () => {
    const director = await tokenPara(await crearUsuario(['DIRECTOR']));
    for (const [metodo, ruta] of [
      ['get', '/api/ajustes/correo'],
      ['put', '/api/ajustes/correo'],
      ['post', '/api/ajustes/correo/prueba'],
      ['put', '/api/ajustes/agregador'],
    ] as const) {
      const res = await request(app)[metodo](ruta).set('Authorization', director).send({});
      expect(res.status, ruta).toBe(403);
    }
    expect((await request(app).get('/api/ajustes/correo')).status).toBe(401);
  });
});
