import { SignJWT } from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { desconectarPrisma, prisma } from '../../src/lib/prisma.js';
import { hashToken } from '../../src/lib/tokens.js';
import { COOKIE_REFRESH } from '../../src/modulos/auth/auth.schema.js';
import {
  PASSWORD,
  appDePruebas,
  cookieDe,
  crearUsuario,
  limpiarBase,
  tokenPara,
} from './ayudantes.js';

const app = appDePruebas();

async function login(email: string, password = PASSWORD): Promise<request.Response> {
  return request(app).post('/api/auth/login').send({ email, password });
}

/** Hace login y devuelve el refresh de la cookie. */
async function refreshInicial(email: string): Promise<string> {
  const res = await login(email);
  const refresh = cookieDe(res.headers['set-cookie'], COOKIE_REFRESH);
  if (!refresh) throw new Error('El login no devolvio cookie de refresh');
  return refresh;
}

/** Simula que el token se uso hace 11 s, fuera de la ventana de gracia. */
async function sacarDeLaVentanaDeGracia(refresh: string): Promise<void> {
  await prisma.tokenRefresh.update({
    where: { hash: hashToken(refresh) },
    data: { usadoEn: new Date(Date.now() - 11_000) },
  });
}

const refrescar = (refresh: string): request.Test =>
  request(app).post('/api/auth/refresh').set('Cookie', `${COOKIE_REFRESH}=${refresh}`);

beforeAll(limpiarBase);
afterAll(desconectarPrisma);

describe('POST /api/auth/login', () => {
  let usuario: { id: number; email: string };

  beforeAll(async () => {
    usuario = await crearUsuario(['ESTUDIANTE'], { email: 'ana@convoca.test' });
  });

  it('con credenciales correctas devuelve access token y deja el refresh en cookie', async () => {
    const res = await login('  ANA@convoca.test ');

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ tipo: 'Bearer', expiraEnSegundos: 900 });
    expect(res.body.data.accessToken).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
    expect(res.body.data.usuario).toMatchObject({ id: usuario.id, email: 'ana@convoca.test' });
    expect(res.body.data).not.toHaveProperty('refreshToken');
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);

    const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) =>
      c.startsWith(`${COOKIE_REFRESH}=`),
    );
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api\/auth/);
    expect(cookie).toMatch(/Max-Age=604800/); // 7 dias
    expect(cookie).not.toMatch(/Secure/); // solo en produccion
  });

  it('guarda el refresh solo como hash', async () => {
    const res = await login(usuario.email);
    const refresh = cookieDe(res.headers['set-cookie'], COOKIE_REFRESH) ?? '';

    expect(await prisma.tokenRefresh.count({ where: { hash: refresh } })).toBe(0);
    expect(await prisma.tokenRefresh.count({ where: { hash: hashToken(refresh) } })).toBe(1);
  });

  it('el access token sirve para GET /api/auth/yo', async () => {
    const { body } = await login(usuario.email);
    const res = await request(app)
      .get('/api/auth/yo')
      .set('Authorization', `Bearer ${body.data.accessToken as string}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: usuario.id, roles: [{ rol: 'ESTUDIANTE' }] });
  });

  it('falla igual con contrasena incorrecta, email inexistente o cuenta desactivada', async () => {
    const inactivo = await crearUsuario(['ESTUDIANTE'], { activo: false });
    const respuestas = await Promise.all([
      login(usuario.email, 'incorrecta'),
      login('nadie@convoca.test'),
      login(inactivo.email),
    ]);

    for (const res of respuestas) {
      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        error: { codigo: 'CREDENCIALES_INVALIDAS', mensaje: 'Email o contrasena incorrectos' },
      });
      expect(res.headers['set-cookie']).toBeUndefined();
    }
  });

  it('valida el cuerpo con zod', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'ana@convoca.test' });
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('VALIDACION');
  });
});

describe('access token', () => {
  let usuario: { id: number; email: string };

  beforeAll(async () => {
    usuario = await crearUsuario(['DOCENTE']);
  });

  const yo = (autorizacion?: string): request.Test => {
    const peticion = request(app).get('/api/auth/yo');
    return autorizacion ? peticion.set('Authorization', autorizacion) : peticion;
  };

  const firmar = (payload: { sub: string; exp: number; iss?: string }, secreto = env.JWT_SECRET) =>
    new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(payload.sub)
      .setIssuer(payload.iss ?? 'convoca-api')
      .setIssuedAt(payload.exp - 900)
      .setExpirationTime(payload.exp)
      .sign(new TextEncoder().encode(secreto));

  it('sin token responde 401', async () => {
    const res = await yo();
    expect(res.status).toBe(401);
    expect(res.body.error.codigo).toBe('NO_AUTENTICADO');
  });

  it('vencido responde 401 TOKEN_VENCIDO', async () => {
    const vencido = await firmar({
      sub: String(usuario.id),
      exp: Math.floor(Date.now() / 1000) - 60,
    });
    const res = await yo(`Bearer ${vencido}`);
    expect(res.status).toBe(401);
    expect(res.body.error.codigo).toBe('TOKEN_VENCIDO');
  });

  it('firmado con otro secreto, de otro emisor o con alg none responde 401', async () => {
    const exp = Math.floor(Date.now() / 1000) + 600;
    const sub = String(usuario.id);
    const otroSecreto = await firmar({ sub, exp }, 'otro-secreto-de-al-menos-32-caracteres!!');
    const otroEmisor = await firmar({ sub, exp, iss: 'otro' });
    const sinFirma = [
      Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url'),
      Buffer.from(JSON.stringify({ sub, exp, iss: 'convoca-api' })).toString('base64url'),
      'x',
    ].join('.');

    for (const token of [otroSecreto, otroEmisor, sinFirma]) {
      const res = await yo(`Bearer ${token}`);
      expect(res.status).toBe(401);
      expect(res.body.error.codigo).toBe('NO_AUTENTICADO');
    }
  });

  it('deja de valer en cuanto la cuenta se desactiva', async () => {
    const otro = await crearUsuario(['ESTUDIANTE']);
    const token = await tokenPara(otro);
    expect((await yo(token)).status).toBe(200);

    await prisma.usuario.update({ where: { id: otro.id }, data: { activo: false } });
    expect((await yo(token)).status).toBe(401);
  });

  it('/yo devuelve solo los roles vigentes hoy', async () => {
    const multi = await crearUsuario([
      'DOCENTE',
      { rol: 'DIRECTOR', desde: -400, hasta: -1 }, // vencio ayer
      { rol: 'TUTOR', desde: -30, hasta: 0 }, // vence hoy: aun vigente
      { rol: 'DECANO', desde: 5 }, // empieza en 5 dias
    ]);
    const res = await yo(await tokenPara(multi));

    expect(res.status).toBe(200);
    const roles = res.body.data.roles as { rol: string }[];
    expect(roles.map((r) => r.rol)).toEqual(['DOCENTE', 'TUTOR']);
  });
});

describe('POST /api/auth/refresh', () => {
  let usuario: { id: number; email: string };

  beforeEach(async () => {
    usuario = await crearUsuario(['ESTUDIANTE']);
  });

  it('rota el refresh: entrega uno nuevo y un access token valido', async () => {
    const inicial = await refreshInicial(usuario.email);
    const res = await refrescar(inicial);

    expect(res.status).toBe(200);
    const nuevo = cookieDe(res.headers['set-cookie'], COOKIE_REFRESH);
    expect(nuevo).toBeDefined();
    expect(nuevo).not.toBe(inicial);

    const yo = await request(app)
      .get('/api/auth/yo')
      .set('Authorization', `Bearer ${res.body.data.accessToken as string}`);
    expect(yo.body.data.id).toBe(usuario.id);
    // El perfil viene con la renovacion: la web no tiene que pedir /yo al abrir.
    expect(res.body.data.usuario).toEqual(yo.body.data);

    const anterior = await prisma.tokenRefresh.findUniqueOrThrow({
      where: { hash: hashToken(inicial) },
    });
    expect(anterior.usadoEn).not.toBeNull();

    // El nuevo tambien rota.
    expect((await refrescar(nuevo ?? '')).status).toBe(200);
  });

  it('reutilizar un refresh ya usado invalida toda la cadena', async () => {
    const inicial = await refreshInicial(usuario.email);
    const segundo = cookieDe((await refrescar(inicial)).headers['set-cookie'], COOKIE_REFRESH);
    const tercero = cookieDe(
      (await refrescar(segundo ?? '')).headers['set-cookie'],
      COOKIE_REFRESH,
    );

    // Alguien presenta el primero, que ya se uso. Aunque sea dentro de los 10 s no hay
    // gracia: no es el inmediatamente anterior (su sucesor tambien se uso).
    const reuso = await refrescar(inicial);
    expect(reuso.status).toBe(401);
    expect(reuso.body.error.codigo).toBe('SESION_INVALIDA');
    expect(reuso.headers['set-cookie']?.[0]).toMatch(new RegExp(`^${COOKIE_REFRESH}=;`));

    // El ultimo de la cadena, que era el legitimo, tambien dejo de valer.
    expect((await refrescar(tercero ?? '')).status).toBe(401);

    const familia = await prisma.tokenRefresh.findMany({ where: { usuarioId: usuario.id } });
    expect(familia).toHaveLength(3);
    expect(familia.every((t) => t.revocadoEn !== null)).toBe(true);

    const evento = await prisma.auditoria.findFirst({
      where: { usuarioId: usuario.id, accion: 'REFRESH_REUTILIZADO' },
    });
    expect(evento).not.toBeNull();
  });

  it('solo invalida la cadena reutilizada: otra sesion del mismo usuario sigue', async () => {
    const sesionA = await refreshInicial(usuario.email);
    const sesionB = await refreshInicial(usuario.email);
    await refrescar(sesionA);
    await sacarDeLaVentanaDeGracia(sesionA);
    expect((await refrescar(sesionA)).status).toBe(401); // reuso en la sesion A

    expect((await refrescar(sesionB)).status).toBe(200);
  });

  it('sin cookie, con un token desconocido o vencido responde 401', async () => {
    const sinCookie = await request(app).post('/api/auth/refresh');
    expect(sinCookie.status).toBe(401);

    expect((await refrescar('no-existe')).status).toBe(401);

    const inicial = await refreshInicial(usuario.email);
    await prisma.tokenRefresh.update({
      where: { hash: hashToken(inicial) },
      data: { expiraEn: new Date(Date.now() - 1000) },
    });
    expect((await refrescar(inicial)).status).toBe(401);
  });
});

describe('ventana de gracia de 10 segundos', () => {
  let usuario: { id: number; email: string };

  beforeEach(async () => {
    usuario = await crearUsuario(['ESTUDIANTE']);
  });

  it('el token inmediatamente anterior dentro de la ventana recibe el mismo par', async () => {
    const inicial = await refreshInicial(usuario.email);
    const primera = await refrescar(inicial);
    const segunda = await refrescar(inicial); // p. ej. la respuesta anterior se perdio

    expect(segunda.status).toBe(200);
    expect(segunda.body.data.accessToken).toBe(primera.body.data.accessToken);
    const refreshPrimera = cookieDe(primera.headers['set-cookie'], COOKIE_REFRESH);
    expect(cookieDe(segunda.headers['set-cookie'], COOKIE_REFRESH)).toBe(refreshPrimera);

    // No se emitio otro token ni se revoco nada, y la sesion sigue rotando.
    const familia = await prisma.tokenRefresh.findMany({ where: { usuarioId: usuario.id } });
    expect(familia).toHaveLength(2);
    expect(familia.every((t) => t.revocadoEn === null)).toBe(true);
    expect((await refrescar(refreshPrimera ?? '')).status).toBe(200);
  });

  it('dos peticiones simultaneas con el mismo token reciben el mismo par', async () => {
    const inicial = await refreshInicial(usuario.email);
    const [a, b] = await Promise.all([refrescar(inicial), refrescar(inicial)]);

    expect([a.status, b.status]).toEqual([200, 200]);
    expect(a.body.data.accessToken).toBe(b.body.data.accessToken);
    expect(cookieDe(a.headers['set-cookie'], COOKIE_REFRESH)).toBe(
      cookieDe(b.headers['set-cookie'], COOKIE_REFRESH),
    );
    expect(await prisma.tokenRefresh.count({ where: { usuarioId: usuario.id } })).toBe(2);
  });

  it('pasada la ventana es reuso: 401 y se revoca la cadena', async () => {
    const inicial = await refreshInicial(usuario.email);
    const primera = await refrescar(inicial);
    await sacarDeLaVentanaDeGracia(inicial);

    const tardia = await refrescar(inicial);
    expect(tardia.status).toBe(401);
    expect(tardia.body.error.codigo).toBe('SESION_INVALIDA');

    // El sucesor legitimo tambien quedo revocado.
    const sucesor = cookieDe(primera.headers['set-cookie'], COOKIE_REFRESH) ?? '';
    expect((await refrescar(sucesor)).status).toBe(401);
    expect(
      await prisma.auditoria.count({
        where: { usuarioId: usuario.id, accion: 'REFRESH_REUTILIZADO' },
      }),
    ).toBe(1);
  });

  it('el par guardado esta cifrado: en la base no aparece ningun token en claro', async () => {
    const inicial = await refreshInicial(usuario.email);
    const primera = await refrescar(inicial);
    const fila = await prisma.tokenRefresh.findUniqueOrThrow({
      where: { hash: hashToken(inicial) },
    });

    expect(fila.sucesorCifrado).not.toBeNull();
    expect(fila.sucesorCifrado).not.toContain(primera.body.data.accessToken as string);
    expect(fila.sucesorCifrado).not.toContain(
      cookieDe(primera.headers['set-cookie'], COOKIE_REFRESH),
    );
  });
});

describe('POST /api/auth/logout', () => {
  it('invalida el refresh y borra la cookie', async () => {
    const usuario = await crearUsuario(['ESTUDIANTE']);
    const refresh = await refreshInicial(usuario.email);

    const res = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', `${COOKIE_REFRESH}=${refresh}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { sesionCerrada: true } });
    expect(res.headers['set-cookie']?.[0]).toMatch(new RegExp(`^${COOKIE_REFRESH}=;`));

    expect((await refrescar(refresh)).status).toBe(401);
  });

  it('sin sesion es idempotente', async () => {
    const res = await request(app).post('/api/auth/logout');
    expect(res.status).toBe(200);
  });
});

describe('rate limit', () => {
  it('60/min en /api/auth y 300/min en el resto, por separado', async () => {
    const limitada = crearApp({ limites: { auth: 2, general: 3 } });

    const auth = [];
    for (let i = 0; i < 3; i++) auth.push(await request(limitada).post('/api/auth/logout'));
    expect(auth.map((r) => r.status)).toEqual([200, 200, 429]);
    expect(auth[2]?.body.error.codigo).toBe('DEMASIADAS_PETICIONES');
    expect(auth[2]?.headers['retry-after']).toBeDefined();
    expect(auth[0]?.headers['ratelimit-limit']).toBe('2');

    // El resto de la API tiene su propio contador.
    const resto = [];
    for (let i = 0; i < 4; i++) resto.push(await request(limitada).get('/api/no-existe'));
    expect(resto.map((r) => r.status)).toEqual([404, 404, 404, 429]);
  });

  it('cuenta por la IP que manda nginx, tambien desde la red interna de Docker', async () => {
    // supertest llega desde 127.0.0.1: hace de nginx, que pone X-Forwarded-For = $remote_addr.
    const limitada = crearApp({ limites: { auth: 1, general: 10 } });
    const desde = (ip: string) =>
      request(limitada).post('/api/auth/logout').set('X-Forwarded-For', ip);
    expect((await desde('203.0.113.7')).status).toBe(200);
    expect((await desde('203.0.113.7')).status).toBe(429);
    // Otro cliente (un estudiante en la red del campus) tiene su propio contador.
    expect((await desde('10.20.30.40')).status).toBe(200);
    // Detras de un nginx en 172.18.0.5 (red de compose) sigue contando por el cliente.
    expect((await desde('198.51.100.2, 172.18.0.5')).status).toBe(200);
    expect((await desde('198.51.100.2, 172.18.0.5')).status).toBe(429);
  });

  it('los limites por defecto son 60 y 300', async () => {
    const res = await request(crearApp()).post('/api/auth/logout');
    expect(res.headers['ratelimit-limit']).toBe('60');
    const otra = await request(crearApp()).get('/api/no-existe');
    expect(otra.headers['ratelimit-limit']).toBe('300');
  });
});
