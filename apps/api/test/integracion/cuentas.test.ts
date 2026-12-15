import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MENSAJE_FUERA_DEL_PADRON } from '@convoca/compartido';
import type * as ModuloCorreo from '../../src/lib/correo.js';
import type { Correo } from '../../src/lib/correo.js';
import { desconectarPrisma, prisma } from '../../src/lib/prisma.js';
import { COOKIE_REFRESH } from '../../src/modulos/auth/auth.schema.js';
import {
  PASSWORD,
  activarCorreo,
  appDePruebas,
  cookieDe,
  crearUsuario,
  limpiarBase,
  tokenPara,
} from './ayudantes.js';

// Los correos no salen: se guardan aqui y de ahi se lee el codigo, como lo haria el estudiante.
const buzon = vi.hoisted(() => [] as Correo[]);
// Con `caido` el servidor de correo "falla", como enviarCorreo con SMTP caido.
const smtp = vi.hoisted(() => ({ caido: false }));
vi.mock('../../src/lib/correo.js', async () => {
  const { AppError } = await import('../../src/lib/app-error.js');
  const real = await vi.importActual<typeof ModuloCorreo>('../../src/lib/correo.js');
  return {
    ...real,
    enviarCorreo: (correo: Correo) => {
      if (smtp.caido) {
        return Promise.reject(
          new AppError(503, 'CORREO_NO_ENVIADO', 'No pudimos enviar el correo.'),
        );
      }
      buzon.push(correo);
      return Promise.resolve();
    },
  };
});

const app = appDePruebas();
const CLAVE = 'una-clave-muy-larga';

function ultimoCodigo(para: string): string {
  const correo = buzon.filter((c) => c.para === para).at(-1);
  const codigo = /Tu código es: (\d{6})/.exec(correo?.texto ?? '')?.[1];
  if (!codigo) throw new Error(`No llego ningun codigo a ${para}`);
  return codigo;
}

const error = (res: request.Response) =>
  (res.body as { error: { codigo: string; mensaje: string } }).error;

const pedir = (correo: string) => request(app).post('/api/auth/registro/codigo').send({ correo });
const verificar = (correo: string, codigo: string) =>
  request(app).post('/api/auth/registro/verificar').send({ correo, codigo });
const registrar = (correo: string, codigo: string, extra: object = {}) =>
  request(app)
    .post('/api/auth/registro')
    .send({
      correo,
      codigo,
      password: CLAVE,
      ciclo: 3,
      telefono: '987000111',
      intereses: ['Robótica'],
      tecnologias: ['Python'],
      ...extra,
    });
const login = (email: string, password: string) =>
  request(app).post('/api/auth/login').send({ email, password });

async function enPadron(
  correo: string,
  datos: { estado?: 'PENDIENTE' | 'RETIRADO'; nombres?: string } = {},
) {
  return prisma.padronEstudiante.create({
    data: {
      apellidoPaterno: 'Quispe',
      apellidoMaterno: 'Mamani',
      nombres: datos.nombres ?? 'Rosa Elena',
      correo,
      anioIngreso: 2023,
      estado: datos.estado ?? 'PENDIENTE',
    },
  });
}

/** Saca los codigos de ese correo de las ventanas de reenvio (como si hubiera pasado 1 h). */
const envejecerCodigos = (correo: string) =>
  prisma.codigoVerificacion.updateMany({
    where: { correo },
    data: { creadoEn: new Date(Date.now() - 2 * 60 * 60 * 1000) },
  });

beforeAll(async () => {
  await limpiarBase();
  await activarCorreo();
});
beforeEach(() => {
  buzon.length = 0;
});
afterAll(desconectarPrisma);

describe('registro de estudiantes con el padron', () => {
  it('fuera del padron u otro dominio: el mismo mensaje, y no se envia nada', async () => {
    for (const correo of ['nadie@undac.edu.pe', 'rosa@gmail.com']) {
      const res = await pedir(correo);
      expect(res.status).toBe(404);
      expect(error(res)).toEqual({ codigo: 'FUERA_DEL_PADRON', mensaje: MENSAJE_FUERA_DEL_PADRON });
    }
    expect(buzon).toHaveLength(0);
  });

  it('un RETIRADO no puede registrarse: el mismo mensaje que fuera del padron', async () => {
    await enPadron('retirado@undac.edu.pe', { estado: 'RETIRADO' });
    const res = await pedir('retirado@undac.edu.pe');
    expect(res.status).toBe(404);
    expect(error(res).mensaje).toBe(MENSAJE_FUERA_DEL_PADRON);
  });

  it('camino completo: codigo -> verificar (nombre del padron) -> cuenta ESTUDIANTE y sesion', async () => {
    const fila = await enPadron('rquispem@undac.edu.pe');
    const res = await pedir('RQuispeM@undac.edu.pe '); // mayusculas y espacios se normalizan
    expect(res.status).toBe(200);
    expect(buzon).toHaveLength(1);
    const codigo = ultimoCodigo('rquispem@undac.edu.pe');
    expect(buzon[0]?.texto).toContain('Vence en 15 minutos');
    // El boton abre /registro ya en el paso del codigo, con el correo puesto.
    expect(buzon[0]?.boton).toEqual({
      texto: 'Crear mi cuenta',
      url: 'http://localhost:5173/registro?correo=rquispem%40undac.edu.pe&paso=codigo',
    });

    const ver = await verificar('rquispem@undac.edu.pe', codigo);
    expect(ver.status).toBe(200);
    expect(ver.body).toEqual({
      data: {
        nombres: 'Rosa Elena',
        apellidos: 'Quispe Mamani',
        correo: 'rquispem@undac.edu.pe',
        tipo: 'ESTUDIANTE',
        anioIngreso: 2023,
      },
    });

    // El nombre no se edita: lo que mande el cliente se ignora.
    const reg = await registrar('rquispem@undac.edu.pe', codigo, { nombres: 'Otro Nombre' });
    expect(reg.status).toBe(201);
    expect(cookieDe(reg.headers['set-cookie'], COOKIE_REFRESH)).toBeTruthy();
    const { usuario } = (
      reg.body as { data: { usuario: { nombres: string; roles: { rol: string }[] } } }
    ).data;
    expect(usuario.nombres).toBe('Rosa Elena');
    expect(usuario.roles.map((r) => r.rol)).toEqual(['ESTUDIANTE']);

    const guardado = await prisma.padronEstudiante.findUniqueOrThrow({
      where: { id: fila.id },
      select: {
        estado: true,
        usuario: { select: { ciclo: true, intereses: true, tecnologias: true } },
      },
    });
    expect(guardado).toEqual({
      estado: 'REGISTRADO',
      usuario: { ciclo: 3, intereses: ['Robótica'], tecnologias: ['Python'] },
    });
    expect((await login('rquispem@undac.edu.pe', CLAVE)).status).toBe(200);

    // El codigo ya se consumio y la cuenta ya existe.
    const otra = await pedir('rquispem@undac.edu.pe');
    expect(otra.status).toBe(409);
    expect(error(otra).codigo).toBe('YA_REGISTRADO');
    expect((await registrar('rquispem@undac.edu.pe', codigo)).status).toBe(409);
  });

  it('un estudiante sin semestre no crea su cuenta', async () => {
    await enPadron('sinsemestre@undac.edu.pe');
    await pedir('sinsemestre@undac.edu.pe');
    const codigo = ultimoCodigo('sinsemestre@undac.edu.pe');
    const res = await registrar('sinsemestre@undac.edu.pe', codigo, { ciclo: null });
    expect(res.status).toBe(400);
    expect(error(res).mensaje).toBe('Elige el semestre que cursas');
    // El codigo sigue valiendo: corrige y crea su cuenta.
    expect((await registrar('sinsemestre@undac.edu.pe', codigo)).status).toBe(201);
  });

  it('un docente del padron se registra igual y nace con DOCENTE y TUTOR, sin semestre', async () => {
    const fila = await prisma.padronEstudiante.create({
      data: {
        tipo: 'DOCENTE',
        apellidoPaterno: 'Salazar',
        apellidoMaterno: 'Inga',
        nombres: 'Bruno',
        correo: 'bsalazari@undac.edu.pe',
        anioIngreso: null,
      },
    });
    expect((await pedir('bsalazari@undac.edu.pe')).status).toBe(200);
    const codigo = ultimoCodigo('bsalazari@undac.edu.pe');
    const ver = await verificar('bsalazari@undac.edu.pe', codigo);
    expect(ver.body).toEqual({
      data: {
        nombres: 'Bruno',
        apellidos: 'Salazar Inga',
        correo: 'bsalazari@undac.edu.pe',
        tipo: 'DOCENTE',
        anioIngreso: null,
      },
    });
    // Lo que no se le pide (semestre, tecnologias) se ignora si llega.
    const reg = await registrar('bsalazari@undac.edu.pe', codigo, { ciclo: 5 });
    expect(reg.status).toBe(201);
    const { usuario } = (reg.body as { data: { usuario: { roles: { rol: string }[] } } }).data;
    expect(usuario.roles.map((r) => r.rol).sort()).toEqual(['DOCENTE', 'TUTOR']);
    const guardado = await prisma.padronEstudiante.findUniqueOrThrow({
      where: { id: fila.id },
      select: {
        estado: true,
        usuario: { select: { ciclo: true, telefono: true, intereses: true, tecnologias: true } },
      },
    });
    expect(guardado).toEqual({
      estado: 'REGISTRADO',
      usuario: { ciclo: null, telefono: '987000111', intereses: ['Robótica'], tecnologias: [] },
    });
  });

  it('el codigo admite 5 intentos; despues ni el correcto sirve', async () => {
    await enPadron('intentos@undac.edu.pe');
    await pedir('intentos@undac.edu.pe');
    const codigo = ultimoCodigo('intentos@undac.edu.pe');
    const malo = codigo === '000000' ? '111111' : '000000';

    const r1 = await verificar('intentos@undac.edu.pe', malo);
    expect(r1.status).toBe(400);
    expect(error(r1)).toEqual({
      codigo: 'CODIGO_INCORRECTO',
      mensaje: 'Código incorrecto. Te quedan 4 intentos.',
    });
    for (let i = 0; i < 3; i += 1) await verificar('intentos@undac.edu.pe', malo);
    const r5 = await verificar('intentos@undac.edu.pe', malo);
    expect(r5.status).toBe(429);
    expect(error(r5).codigo).toBe('CODIGO_AGOTADO');
    expect((await verificar('intentos@undac.edu.pe', codigo)).status).toBe(400);
    expect((await registrar('intentos@undac.edu.pe', codigo)).status).toBe(400);
    expect(await prisma.usuario.count({ where: { email: 'intentos@undac.edu.pe' } })).toBe(0);
  });

  it('un codigo vencido no sirve', async () => {
    await enPadron('vencido@undac.edu.pe');
    await pedir('vencido@undac.edu.pe');
    await prisma.codigoVerificacion.updateMany({
      where: { correo: 'vencido@undac.edu.pe' },
      data: { expiraEn: new Date(Date.now() - 1000) },
    });
    const res = await verificar('vencido@undac.edu.pe', ultimoCodigo('vencido@undac.edu.pe'));
    expect(res.status).toBe(410);
    expect(error(res).codigo).toBe('CODIGO_VENCIDO');
  });

  it('limita los reenvios: uno por minuto y cinco por hora; pedir otro anula el anterior', async () => {
    await enPadron('reenvios@undac.edu.pe');
    expect((await pedir('reenvios@undac.edu.pe')).status).toBe(200);
    const primero = ultimoCodigo('reenvios@undac.edu.pe');
    const pronto = await pedir('reenvios@undac.edu.pe');
    expect(pronto.status).toBe(429);
    expect(error(pronto).codigo).toBe('ESPERA_REENVIO');

    // Cuatro mas, separados por mas de un minuto.
    for (let i = 0; i < 4; i += 1) {
      await prisma.codigoVerificacion.updateMany({
        where: { correo: 'reenvios@undac.edu.pe' },
        data: { creadoEn: new Date(Date.now() - (10 - i) * 60_000) },
      });
      expect((await pedir('reenvios@undac.edu.pe')).status).toBe(200);
    }
    await prisma.codigoVerificacion.updateMany({
      where: { correo: 'reenvios@undac.edu.pe' },
      data: { creadoEn: new Date(Date.now() - 5 * 60_000) },
    });
    const sexto = await pedir('reenvios@undac.edu.pe');
    expect(sexto.status).toBe(429);
    expect(error(sexto).codigo).toBe('DEMASIADOS_CODIGOS');

    const ultimo = ultimoCodigo('reenvios@undac.edu.pe');
    if (ultimo !== primero) {
      expect((await verificar('reenvios@undac.edu.pe', primero)).status).toBe(400);
    }
    expect((await verificar('reenvios@undac.edu.pe', ultimo)).status).toBe(200);
    await envejecerCodigos('reenvios@undac.edu.pe');
  });
});

describe('un RETIRADO que intenta entrar', () => {
  it('recibe el mismo error que una contrasena incorrecta y no le llega codigo de recuperacion', async () => {
    const admin = await tokenPara(await crearUsuario(['ADMIN']));
    const fila = await enPadron('pvegar@undac.edu.pe', { nombres: 'Pedro' });
    await pedir('pvegar@undac.edu.pe');
    await registrar('pvegar@undac.edu.pe', ultimoCodigo('pvegar@undac.edu.pe'));
    expect((await login('pvegar@undac.edu.pe', CLAVE)).status).toBe(200);

    await request(app)
      .post('/api/padron/quitar')
      .set('Authorization', admin)
      .send({ ids: [fila.id] });

    const retirado = await login('pvegar@undac.edu.pe', CLAVE);
    const incorrecta = await login('pvegar@undac.edu.pe', 'otra-clave-cualquiera');
    expect(retirado.status).toBe(401);
    expect(retirado.body).toEqual(incorrecta.body);

    buzon.length = 0;
    const rec = await request(app)
      .post('/api/auth/recuperacion/codigo')
      .send({ correo: 'pvegar@undac.edu.pe' });
    expect(rec.status).toBe(200);
    expect(buzon).toHaveLength(0);
  });
});

describe('olvide mi contrasena', () => {
  it('cualquier cuenta activa: codigo -> contrasena nueva, y se cierran sus sesiones', async () => {
    const tutor = await crearUsuario(['TUTOR'], { email: 'tutora@convoca.test' });
    const sesion = await login('tutora@convoca.test', PASSWORD);
    const refresh = cookieDe(sesion.headers['set-cookie'], COOKIE_REFRESH) ?? '';

    expect(
      (await request(app).post('/api/auth/recuperacion/codigo').send({ correo: tutor.email }))
        .status,
    ).toBe(200);
    const codigo = ultimoCodigo(tutor.email);
    expect(buzon.at(-1)?.asunto).toContain('cambiar tu contraseña');
    expect(buzon.at(-1)?.boton.url).toBe(
      `http://localhost:5173/recuperar?correo=${encodeURIComponent(tutor.email)}&paso=codigo`,
    );

    const cambio = await request(app)
      .post('/api/auth/recuperacion')
      .send({ correo: tutor.email, codigo, password: CLAVE });
    expect(cambio.status).toBe(200);
    expect((await login(tutor.email, PASSWORD)).status).toBe(401);
    expect((await login(tutor.email, CLAVE)).status).toBe(200);
    const renovar = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `${COOKIE_REFRESH}=${refresh}`);
    expect(renovar.status).toBe(401);
    // El codigo era de un solo uso.
    expect(
      (
        await request(app)
          .post('/api/auth/recuperacion')
          .send({ correo: tutor.email, codigo, password: 'otra-clave-larga' })
      ).status,
    ).toBe(400);
  });

  it('un correo sin cuenta recibe la misma respuesta, sin correo enviado', async () => {
    const res = await request(app)
      .post('/api/auth/recuperacion/codigo')
      .send({ correo: 'nadie@convoca.test' });
    expect(res.status).toBe(200);
    expect(Object.keys((res.body as { data: object }).data).sort()).toEqual([
      'reenviarDesde',
      'venceEn',
    ]);
    expect(buzon).toHaveLength(0);
  });
});

describe('administracion de cuentas de personal', () => {
  let admin: { id: number; email: string };
  let token: string;
  beforeAll(async () => {
    admin = await crearUsuario(['ADMIN'], { email: 'admin-cuentas@convoca.test' });
    token = await tokenPara(admin);
  });

  const crear = (datos: object, t = token) =>
    request(app).post('/api/usuarios').set('Authorization', t).send(datos);
  const editar = (id: number, cambio: object) =>
    request(app).patch(`/api/usuarios/${id}`).set('Authorization', token).send(cambio);

  const ASIGNADA = 'asignada-por-el-admin';
  const datosPersonal = (email: string, extra: object = {}) => ({
    email,
    nombres: 'Elsa',
    apellidos: 'Rojas',
    roles: ['SECRETARIA'],
    password: ASIGNADA,
    ...extra,
  });

  it('crea personal con sus roles; no con un correo de estudiante ni repetido; solo ADMIN', async () => {
    const res = await crear(
      datosPersonal('Secretaria2@convoca.test', {
        roles: ['SECRETARIA', 'PROMOTOR', 'SECRETARIA'],
      }),
    );
    expect(res.status).toBe(201);
    const data = (res.body as { data: Record<string, unknown> }).data;
    expect(data).toMatchObject({
      email: 'secretaria2@convoca.test',
      roles: ['PROMOTOR', 'SECRETARIA'],
      activo: true,
      enPadron: false,
    });
    // La contrasena nunca vuelve en la respuesta, y no sale ningun correo.
    expect(JSON.stringify(res.body)).not.toContain(ASIGNADA);
    expect(buzon).toHaveLength(0);
    expect((await crear(datosPersonal('secretaria2@convoca.test'))).status).toBe(409);

    await enPadron('alumno-personal@undac.edu.pe');
    expect((await crear(datosPersonal('alumno-personal@undac.edu.pe'))).status).toBe(409);
    // ESTUDIANTE no es un rol de personal; sin roles o con una contrasena corta, tampoco.
    expect((await crear(datosPersonal('e@convoca.test', { roles: ['ESTUDIANTE'] }))).status).toBe(
      400,
    );
    expect((await crear(datosPersonal('e@convoca.test', { roles: [] }))).status).toBe(400);
    expect((await crear(datosPersonal('e@convoca.test', { password: 'corta' }))).status).toBe(400);
    const docente = await tokenPara(await crearUsuario(['DOCENTE']));
    expect((await crear(datosPersonal('z@convoca.test'), docente)).status).toBe(403);
  });

  it('con la contrasena asignada solo puede cambiarla; despues entra a todo', async () => {
    expect((await crear(datosPersonal('nueva-secretaria@convoca.test'))).status).toBe(201);
    const entrada = await login('nueva-secretaria@convoca.test', ASIGNADA);
    expect(entrada.status).toBe(200);
    const { accessToken, usuario } = (
      entrada.body as { data: { accessToken: string; usuario: { debeCambiarContrasena: boolean } } }
    ).data;
    expect(usuario.debeCambiarContrasena).toBe(true);
    const conToken = `Bearer ${accessToken}`;
    // Ve su perfil, pero nada mas hasta cambiarla.
    expect((await request(app).get('/api/auth/yo').set('Authorization', conToken)).status).toBe(
      200,
    );
    const bloqueada = await request(app).get('/api/avisos').set('Authorization', conToken);
    expect(bloqueada.status).toBe(403);
    expect(error(bloqueada).codigo).toBe('DEBE_CAMBIAR_CONTRASENA');

    const cambiar = (body: object, t = conToken) =>
      request(app).post('/api/auth/contrasena').set('Authorization', t).send(body);
    const mal = await cambiar({ actual: 'no-es-esta-clave', nueva: CLAVE });
    expect(mal.status).toBe(400);
    expect(error(mal).codigo).toBe('CONTRASENA_ACTUAL_INCORRECTA');
    expect((await cambiar({ actual: ASIGNADA, nueva: ASIGNADA })).status).toBe(400);

    const bien = await cambiar({ actual: ASIGNADA, nueva: CLAVE });
    expect(bien.status).toBe(200);
    expect(cookieDe(bien.headers['set-cookie'], COOKIE_REFRESH)).toBeTruthy();
    const nueva = (
      bien.body as { data: { accessToken: string; usuario: { debeCambiarContrasena: boolean } } }
    ).data;
    expect(nueva.usuario.debeCambiarContrasena).toBe(false);
    expect(
      (await request(app).get('/api/avisos').set('Authorization', `Bearer ${nueva.accessToken}`))
        .status,
    ).toBe(200);
    expect((await login('nueva-secretaria@convoca.test', ASIGNADA)).status).toBe(401);
    expect((await login('nueva-secretaria@convoca.test', CLAVE)).status).toBe(200);
  });

  it('un docente del padron que es director: una sola cuenta y su fila queda REGISTRADO', async () => {
    const fila = await prisma.padronEstudiante.create({
      data: {
        tipo: 'DOCENTE',
        apellidoPaterno: 'Vargas',
        apellidoMaterno: 'Ccora',
        nombres: 'Tomas',
        correo: 'tvargasc@undac.edu.pe',
        anioIngreso: null,
      },
    });
    const res = await crear(
      datosPersonal('tvargasc@undac.edu.pe', { roles: ['DIRECTOR', 'DOCENTE', 'TUTOR'] }),
    );
    expect(res.status).toBe(201);
    const data = (res.body as { data: { id: number; roles: string[]; enPadron: boolean } }).data;
    expect(data.roles.sort()).toEqual(['DIRECTOR', 'DOCENTE', 'TUTOR']);
    expect(data.enPadron).toBe(true);
    expect(
      await prisma.padronEstudiante.findUniqueOrThrow({
        where: { id: fila.id },
        select: { estado: true, usuarioId: true },
      }),
    ).toEqual({ estado: 'REGISTRADO', usuarioId: data.id });
    // Ya tiene cuenta: no se registra otra vez.
    expect(error(await pedir('tvargasc@undac.edu.pe')).codigo).toBe('YA_REGISTRADO');
  });

  it('cualquier cuenta cambia su contrasena desde su perfil, con la actual', async () => {
    const yo = await crearUsuario(['ESTUDIANTE'], { email: 'cambia-la-suya@undac.edu.pe' });
    const t = await tokenPara(yo);
    const res = await request(app)
      .post('/api/auth/contrasena')
      .set('Authorization', t)
      .send({ actual: PASSWORD, nueva: CLAVE });
    expect(res.status).toBe(200);
    expect((await login(yo.email, CLAVE)).status).toBe(200);
    // Las sesiones anteriores quedan cerradas: solo vale la que se abrio al cambiarla.
    expect(await prisma.tokenRefresh.count({ where: { usuarioId: yo.id, revocadoEn: null } })).toBe(
      2,
    );
    expect(
      (await request(app).post('/api/auth/contrasena').send({ actual: 'x', nueva: CLAVE })).status,
    ).toBe(401);
  });

  it('agrega y quita roles, desactiva y reactiva; el admin no se quita a si mismo', async () => {
    const persona = await crearUsuario(['DOCENTE'], { email: 'docente-roles@convoca.test' });
    const roles = async (cambio: object) =>
      ((await editar(persona.id, cambio)).body as { data: { roles: string[] } }).data.roles;

    expect(await roles({ agregarRol: 'TUTOR' })).toEqual(['DOCENTE', 'TUTOR']);
    expect((await editar(persona.id, { agregarRol: 'TUTOR' })).status).toBe(409);
    expect(await roles({ quitarRol: 'DOCENTE' })).toEqual(['TUTOR']);
    expect((await editar(persona.id, { agregarRol: 'TUTOR', activo: false })).status).toBe(400);

    expect((await editar(persona.id, { activo: false })).status).toBe(200);
    expect((await login(persona.email, PASSWORD)).status).toBe(401);
    expect((await editar(persona.id, { activo: true })).status).toBe(200);
    expect((await login(persona.email, PASSWORD)).status).toBe(200);

    expect((await editar(admin.id, { quitarRol: 'ADMIN' })).status).toBe(409);
    expect((await editar(admin.id, { activo: false })).status).toBe(409);
    expect((await editar(999_999, { activo: false })).status).toBe(404);
  });

  it('la lista muestra al personal por defecto; los estudiantes, si se piden', async () => {
    await crearUsuario(['ESTUDIANTE'], { email: 'solo-estudiante@undac.edu.pe' });
    await crearUsuario(['ESTUDIANTE', 'PROMOTOR'], { email: 'promotora@undac.edu.pe' });
    const correos = async (query: Record<string, string>) =>
      (
        (await request(app).get('/api/usuarios/admin').query(query).set('Authorization', token))
          .body as { data: { email: string }[] }
      ).data.map((u) => u.email);

    const personal = await correos({});
    expect(personal).toContain('promotora@undac.edu.pe');
    expect(personal).toContain('admin-cuentas@convoca.test');
    expect(personal).not.toContain('solo-estudiante@undac.edu.pe');
    const estudiantes = await correos({ alcance: 'estudiantes' });
    expect(estudiantes).toContain('solo-estudiante@undac.edu.pe');
    expect(estudiantes).not.toContain('admin-cuentas@convoca.test');
    expect(await correos({ alcance: 'todos' })).toContain('solo-estudiante@undac.edu.pe');
    expect(await correos({ rol: 'ESTUDIANTE' })).toContain('solo-estudiante@undac.edu.pe');
  });
});
