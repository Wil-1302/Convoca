import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MENSAJE_CUENTA_PENDIENTE } from '@convoca/compartido';
import type * as ModuloCorreo from '../../src/lib/correo.js';
import type { Correo } from '../../src/lib/correo.js';
import { desconectarPrisma, prisma } from '../../src/lib/prisma.js';
import {
  PASSWORD,
  activarCorreo,
  appDePruebas,
  crearUsuario,
  limpiarBase,
  tokenPara,
} from './ayudantes.js';

// Ningun correo sale de verdad: se guardan aqui.
const buzon = vi.hoisted(() => [] as Correo[]);
vi.mock('../../src/lib/correo.js', async () => {
  const real = await vi.importActual<typeof ModuloCorreo>('../../src/lib/correo.js');
  return {
    ...real,
    enviarCorreo: (correo: Correo) => {
      buzon.push(correo);
      return Promise.resolve();
    },
  };
});

const app = appDePruebas();
const CLAVE = 'mi-clave-sin-correo';

const error = (res: request.Response) =>
  (res.body as { error: { codigo: string; mensaje: string } }).error;

const verificar = (correo: string) =>
  request(app).post('/api/auth/registro/sin-correo/verificar').send({ correo });
const solicitar = (correo: string, extra: object = {}) =>
  request(app)
    .post('/api/auth/registro/sin-correo')
    .send({
      correo,
      password: CLAVE,
      ciclo: 5,
      telefono: null,
      intereses: ['Robótica'],
      tecnologias: ['Python'],
      ...extra,
    });
const login = (email: string, password = CLAVE) =>
  request(app).post('/api/auth/login').send({ email, password });

function enPadron(correo: string, tipo: 'ESTUDIANTE' | 'DOCENTE' = 'ESTUDIANTE') {
  return prisma.padronEstudiante.create({
    data: {
      tipo,
      apellidoPaterno: 'Huaman',
      apellidoMaterno: 'Rojas',
      nombres: 'Luz Marina',
      correo,
      anioIngreso: tipo === 'ESTUDIANTE' ? 2024 : null,
    },
  });
}

let token: string;
const comoAdmin = (r: request.Test) => r.set('Authorization', token);
const pendientes = async () =>
  (await comoAdmin(request(app).get('/api/usuarios/pendientes'))).body.data as {
    id: number;
    email: string;
    tipo: string;
    anioIngreso: number | null;
  }[];

beforeAll(async () => {
  await limpiarBase();
  token = await tokenPara(await crearUsuario(['ADMIN']));
});
beforeEach(() => {
  buzon.length = 0;
});
afterAll(desconectarPrisma);

describe('registro sin correo configurado: la cuenta espera la aprobacion del admin', () => {
  it('/api/ajustes dice que no hay correo, y el registro con codigo no esta', async () => {
    expect((await request(app).get('/api/ajustes')).body.data).toEqual({
      demo: false,
      correo: false,
    });
    await enPadron('lhuamanr@undac.edu.pe');
    const res = await request(app)
      .post('/api/auth/registro/codigo')
      .send({ correo: 'lhuamanr@undac.edu.pe' });
    expect(res.status).toBe(409);
    expect(error(res).codigo).toBe('SIN_CORREO');
    expect(buzon).toHaveLength(0);
  });

  it('verificar solo dice estudiante o docente (sin el nombre); fuera del padron, el de siempre', async () => {
    const res = await verificar('LHuamanR@undac.edu.pe');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ tipo: 'ESTUDIANTE' });
    expect((await verificar('nadie@undac.edu.pe')).body.error.codigo).toBe('FUERA_DEL_PADRON');
  });

  it('pide su cuenta: queda pendiente e inactiva; no entra hasta que la aprueben', async () => {
    const sinSemestre = await solicitar('lhuamanr@undac.edu.pe', { ciclo: null });
    expect(sinSemestre.status).toBe(400);

    const res = await solicitar('lhuamanr@undac.edu.pe');
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({ pendiente: true });
    expect(res.headers['set-cookie']).toBeUndefined();

    const cuenta = await prisma.usuario.findUniqueOrThrow({
      where: { email: 'lhuamanr@undac.edu.pe' },
      select: { activo: true, pendienteAprobacion: true, ciclo: true },
    });
    expect(cuenta).toEqual({ activo: false, pendienteAprobacion: true, ciclo: 5 });
    // Su fila del padron sigue pendiente hasta la aprobacion.
    const fila = await prisma.padronEstudiante.findUniqueOrThrow({
      where: { correo: 'lhuamanr@undac.edu.pe' },
    });
    expect(fila.estado).toBe('PENDIENTE');

    const entrar = await login('lhuamanr@undac.edu.pe');
    expect(entrar.status).toBe(403);
    expect(error(entrar)).toEqual({
      codigo: 'CUENTA_PENDIENTE',
      mensaje: MENSAJE_CUENTA_PENDIENTE,
    });
    // Con otra contrasena no se revela que la cuenta existe.
    expect((await login('lhuamanr@undac.edu.pe', 'otra-clave-cualquiera')).status).toBe(401);

    // Pedirla otra vez lo dice.
    const otra = await solicitar('lhuamanr@undac.edu.pe');
    expect(otra.status).toBe(409);
    expect(error(otra).codigo).toBe('CUENTA_PENDIENTE');
  });

  it('el admin la ve en pendientes (no en la lista de cuentas) y la aprueba: entra', async () => {
    const [pendiente] = await pendientes();
    expect(pendiente).toMatchObject({
      email: 'lhuamanr@undac.edu.pe',
      tipo: 'ESTUDIANTE',
      anioIngreso: 2024,
    });
    const lista = await comoAdmin(request(app).get('/api/usuarios/admin?alcance=todos'));
    expect(
      (lista.body.data as { email: string }[]).some((u) => u.email === 'lhuamanr@undac.edu.pe'),
    ).toBe(false);
    // No se edita ni se le restablece la contrasena mientras espera.
    const editar = await comoAdmin(
      request(app).patch(`/api/usuarios/${pendiente?.id}`).send({ agregarRol: 'TUTOR' }),
    );
    expect(editar.status).toBe(409);

    const res = await comoAdmin(request(app).post(`/api/usuarios/${pendiente?.id}/aprobar`));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ activo: true, roles: ['ESTUDIANTE'], enPadron: true });
    const fila = await prisma.padronEstudiante.findUniqueOrThrow({
      where: { correo: 'lhuamanr@undac.edu.pe' },
    });
    expect(fila).toMatchObject({ estado: 'REGISTRADO', usuarioId: pendiente?.id });
    expect(await pendientes()).toHaveLength(0);

    expect((await login('lhuamanr@undac.edu.pe')).status).toBe(200);
    // Ya aprobada, no se aprueba ni se rechaza otra vez.
    expect(
      (await comoAdmin(request(app).post(`/api/usuarios/${pendiente?.id}/rechazar`))).status,
    ).toBe(404);
  });

  it('un docente pide la suya sin semestre; el admin la rechaza y el correo queda libre', async () => {
    await enPadron('dprofesorr@undac.edu.pe', 'DOCENTE');
    expect((await verificar('dprofesorr@undac.edu.pe')).body.data).toEqual({ tipo: 'DOCENTE' });
    expect((await solicitar('dprofesorr@undac.edu.pe', { ciclo: null })).status).toBe(201);
    const [pendiente] = await pendientes();
    expect(pendiente).toMatchObject({ tipo: 'DOCENTE', anioIngreso: null });

    const res = await comoAdmin(request(app).post(`/api/usuarios/${pendiente?.id}/rechazar`));
    expect(res.status).toBe(200);
    expect(await prisma.usuario.count({ where: { email: 'dprofesorr@undac.edu.pe' } })).toBe(0);
    // Vuelve a pedirla, y esta vez la aprueban con DOCENTE y TUTOR.
    expect((await solicitar('dprofesorr@undac.edu.pe')).status).toBe(201);
    const [otra] = await pendientes();
    const aprobada = await comoAdmin(request(app).post(`/api/usuarios/${otra?.id}/aprobar`));
    expect(aprobada.body.data.roles).toEqual(['DOCENTE', 'TUTOR']);
    expect(
      (
        await prisma.usuario.findUniqueOrThrow({
          where: { email: 'dprofesorr@undac.edu.pe' },
          select: { ciclo: true },
        })
      ).ciclo,
    ).toBeNull();
  });

  it('solo un ADMIN ve, aprueba o rechaza pendientes', async () => {
    const estudiante = await tokenPara(await crearUsuario(['ESTUDIANTE']));
    expect(
      (await request(app).get('/api/usuarios/pendientes').set('Authorization', estudiante)).status,
    ).toBe(403);
    expect(
      (await request(app).post('/api/usuarios/1/aprobar').set('Authorization', estudiante)).status,
    ).toBe(403);
  });

  it('«Olvidé mi contraseña» manda a la administracion: no hay codigo sin correo', async () => {
    const res = await request(app)
      .post('/api/auth/recuperacion/codigo')
      .send({ correo: 'lhuamanr@undac.edu.pe' });
    expect(res.status).toBe(409);
    expect(error(res).codigo).toBe('SIN_CORREO');
    expect(buzon).toHaveLength(0);
  });
});

describe('el admin restablece la contrasena de una cuenta', () => {
  it('temporal: cierra sus sesiones, entra con ella y tiene que cambiarla', async () => {
    const persona = await crearUsuario(['DOCENTE']);
    const antes = await request(app)
      .post('/api/auth/login')
      .send({ email: persona.email, password: PASSWORD });
    expect(antes.status).toBe(200);

    const res = await comoAdmin(
      request(app)
        .post(`/api/usuarios/${persona.id}/contrasena`)
        .send({ password: 'temporal-del-admin' }),
    );
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain('temporal-del-admin');
    expect(
      await prisma.tokenRefresh.count({ where: { usuarioId: persona.id, revocadoEn: null } }),
    ).toBe(0);
    expect((await login(persona.email, PASSWORD)).status).toBe(401);
    const entra = await login(persona.email, 'temporal-del-admin');
    expect(entra.status).toBe(200);
    expect(entra.body.data.usuario.debeCambiarContrasena).toBe(true);
    // La contrasena nunca llega a la auditoria.
    const auditoria = await prisma.auditoria.findMany({
      where: { entidad: 'usuarios', entidadId: String(persona.id) },
      select: { antes: true, despues: true },
    });
    expect(auditoria.length).toBeGreaterThan(0);
    expect(JSON.stringify(auditoria)).not.toContain('password');
  });

  it('no la suya (la cambia en Mi cuenta), no una inexistente, no corta; solo ADMIN', async () => {
    const admin = await crearUsuario(['ADMIN']);
    const suToken = await tokenPara(admin);
    const propia = await request(app)
      .post(`/api/usuarios/${admin.id}/contrasena`)
      .set('Authorization', suToken)
      .send({ password: 'temporal-del-admin' });
    expect(propia.status).toBe(403);
    const ninguna = await comoAdmin(
      request(app).post('/api/usuarios/99999/contrasena').send({ password: 'temporal-del-admin' }),
    );
    expect(ninguna.status).toBe(404);
    const corta = await comoAdmin(
      request(app).post(`/api/usuarios/${admin.id}/contrasena`).send({ password: 'corta' }),
    );
    expect(corta.status).toBe(400);
    const docente = await tokenPara(await crearUsuario(['DOCENTE']));
    const sinPermiso = await request(app)
      .post(`/api/usuarios/${admin.id}/contrasena`)
      .set('Authorization', docente)
      .send({ password: 'temporal-del-admin' });
    expect(sinPermiso.status).toBe(403);
  });
});

describe('con el correo probado, el registro vuelve solo al codigo', () => {
  it('el registro sin codigo se cierra y el de codigo se abre', async () => {
    await activarCorreo();
    expect((await request(app).get('/api/ajustes')).body.data.correo).toBe(true);
    await enPadron('ncorreor@undac.edu.pe');
    const sin = await verificar('ncorreor@undac.edu.pe');
    expect(sin.status).toBe(409);
    const con = await request(app)
      .post('/api/auth/registro/codigo')
      .send({ correo: 'ncorreor@undac.edu.pe' });
    expect(con.status).toBe(200);
    expect(buzon.at(-1)?.para).toBe('ncorreor@undac.edu.pe');

    // Si el correo se cambia y no se prueba de nuevo, vuelve la aprobacion.
    await activarCorreo(false);
    expect((await request(app).get('/api/ajustes')).body.data.correo).toBe(false);
    expect((await verificar('ncorreor@undac.edu.pe')).status).toBe(200);
  });
});
