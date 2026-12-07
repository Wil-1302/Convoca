import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PROXIES_DE_CONFIANZA } from '../../src/app.js';
import { ejecutarConContexto } from '../../src/lib/contexto.js';
import { responder } from '../../src/lib/respuesta.js';
import {
  desconectarPrisma,
  prisma,
  transaccion,
  type ClienteTransaccion,
} from '../../src/lib/prisma.js';
import { contextoAuditoria } from '../../src/middleware/audit.js';
import { autenticar } from '../../src/middleware/auth.js';
import { manejarErrores } from '../../src/middleware/error.js';
import { COOKIE_REFRESH } from '../../src/modulos/auth/auth.schema.js';
import {
  PASSWORD,
  appDePruebas,
  cookieDe,
  crearUsuario,
  limpiarBase,
  tokenPara,
} from './ayudantes.js';

beforeAll(limpiarBase);
afterAll(desconectarPrisma);

/** auditoria.id es BigInt, que JSON.stringify no sabe serializar. */
const aTexto = (valor: unknown): string =>
  JSON.stringify(valor, (_k, v: unknown) => (typeof v === 'bigint' ? String(v) : v));

/** Ultima fila de auditoria de una entidad, con antes/despues como objetos. */
async function ultimaAuditoria(entidad: string, entidadId: string) {
  return prisma.auditoria.findFirst({ where: { entidad, entidadId }, orderBy: { id: 'desc' } });
}

describe('aprobaciones y auditoria son solo de insercion', () => {
  let aprobacionId = 0;
  let auditoriaId = 0n;

  beforeAll(async () => {
    const usuario = await crearUsuario(['DIRECTOR']);
    const tipo = await prisma.tipoTramite.create({
      data: { codigo: 'SOLO_INS', nombre: '-', descripcion: '-', esquemaCampos: [] },
    });
    const solicitud = await prisma.solicitud.create({
      data: { codigo: 'SOLO-INS-1', tipoTramiteId: tipo.id, solicitanteId: usuario.id },
    });
    const aprobacion = await prisma.aprobacion.create({
      data: {
        solicitudId: solicitud.id,
        paso: 1,
        aprobadorId: usuario.id,
        decision: 'APROBADA',
        hashFirma: 'x',
      },
    });
    aprobacionId = aprobacion.id;
    const fila = await prisma.auditoria.create({
      data: { accion: 'PRUEBA', entidad: 'x', entidadId: '1' },
    });
    auditoriaId = fila.id;
  });

  it('rechaza UPDATE sobre aprobaciones', async () => {
    await expect(
      prisma.aprobacion.update({ where: { id: aprobacionId }, data: { comentario: 'editado' } }),
    ).rejects.toThrow(/solo insercion: UPDATE no permitido/);
    await expect(
      prisma.$executeRaw`UPDATE aprobaciones SET decision = 'RECHAZADA' WHERE id = ${aprobacionId}`,
    ).rejects.toThrow(/solo insercion/);
  });

  it('rechaza UPDATE sobre auditoria', async () => {
    await expect(
      prisma.auditoria.update({ where: { id: auditoriaId }, data: { accion: 'OTRA' } }),
    ).rejects.toThrow(/solo insercion: UPDATE no permitido/);
  });

  it('rechaza DELETE sobre ambas', async () => {
    await expect(prisma.aprobacion.delete({ where: { id: aprobacionId } })).rejects.toThrow(
      /solo insercion: DELETE no permitido/,
    );
    await expect(prisma.auditoria.deleteMany({})).rejects.toThrow(/solo insercion/);
  });

  it('las filas siguen intactas', async () => {
    const aprobacion = await prisma.aprobacion.findUniqueOrThrow({ where: { id: aprobacionId } });
    expect(aprobacion).toMatchObject({ decision: 'APROBADA', comentario: null });
    expect(await prisma.auditoria.count({ where: { id: auditoriaId } })).toBe(1);
  });
});

describe('auditoria automatica de escrituras', () => {
  // Una ruta de escritura de prueba con la cadena real de middleware.
  const app = express();
  app.set('trust proxy', PROXIES_DE_CONFIANZA);
  app.use(express.json());
  app.use(contextoAuditoria);
  app.patch('/perfil', autenticar, async (req, res) => {
    const id = req.usuario?.id ?? 0;
    const body = req.body as { telefono: string };
    await prisma.usuario.update({ where: { id }, data: { telefono: body.telefono } });
    responder(res, { ok: true });
  });
  app.post('/transaccion-fallida', autenticar, async (req, res) => {
    const id = req.usuario?.id ?? 0;
    await transaccion(async (tx) => {
      await tx.usuario.update({ where: { id }, data: { telefono: '000000000' } });
      throw new Error('falla a mitad de la transaccion');
    });
    responder(res, { ok: true });
  });
  app.use(manejarErrores);

  it('una escritura deja su fila: usuario, accion, entidad, antes, despues e ip', async () => {
    const usuario = await crearUsuario(['ESTUDIANTE']);
    await prisma.usuario.update({ where: { id: usuario.id }, data: { telefono: '911111111' } });

    const res = await request(app)
      .patch('/perfil')
      .set('Authorization', await tokenPara(usuario))
      .send({ telefono: '922222222' });
    expect(res.status).toBe(200);

    const fila = await ultimaAuditoria('usuarios', String(usuario.id));
    expect(fila).toMatchObject({
      usuarioId: usuario.id,
      accion: 'ACTUALIZAR',
      entidad: 'usuarios',
      entidadId: String(usuario.id),
      antes: expect.objectContaining({ telefono: '911111111' }),
      despues: expect.objectContaining({ telefono: '922222222' }),
    });
    expect(fila?.ip).toMatch(/127\.0\.0\.1|::1/);
  });

  it('nunca guarda la contrasena', async () => {
    const usuario = await crearUsuario(['ESTUDIANTE']);
    await prisma.usuario.update({ where: { id: usuario.id }, data: { passwordHash: 'nuevo' } });

    const filas = await prisma.auditoria.findMany({
      where: { entidad: 'usuarios', entidadId: String(usuario.id) },
    });
    expect(filas.map((f) => f.accion)).toEqual(['CREAR', 'ACTUALIZAR']);
    expect(aTexto(filas)).not.toMatch(/password|scrypt|nuevo/);
  });

  it('sin peticion en curso la accion queda como del sistema (usuario NULL)', async () => {
    const usuario = await crearUsuario(['ESTUDIANTE']);
    const fila = await ultimaAuditoria('usuarios', String(usuario.id));
    expect(fila).toMatchObject({ accion: 'CREAR', usuarioId: null, ip: null });
  });

  it('peticiones concurrentes no mezclan el usuario de la auditoria', async () => {
    const [a, b] = await Promise.all([crearUsuario(['ESTUDIANTE']), crearUsuario(['DOCENTE'])]);
    const [tokenA, tokenB] = await Promise.all([tokenPara(a), tokenPara(b)]);

    await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        request(app)
          .patch('/perfil')
          .set('Authorization', i % 2 === 0 ? tokenA : tokenB)
          .send({ telefono: `9000000${String(i).padStart(2, '0')}` }),
      ),
    );

    for (const usuario of [a, b]) {
      const filas = await prisma.auditoria.findMany({
        where: { entidad: 'usuarios', entidadId: String(usuario.id), accion: 'ACTUALIZAR' },
      });
      expect(filas).toHaveLength(5);
      expect(filas.every((f) => f.usuarioId === usuario.id)).toBe(true);
    }
  });

  it('si la transaccion falla no queda ni el cambio ni su auditoria', async () => {
    const usuario = await crearUsuario(['ESTUDIANTE']);
    const antes = await prisma.auditoria.count();

    const res = await request(app)
      .post('/transaccion-fallida')
      .set('Authorization', await tokenPara(usuario));
    expect(res.status).toBe(500);

    expect(await prisma.auditoria.count()).toBe(antes);
    const fila = await prisma.usuario.findUniqueOrThrow({ where: { id: usuario.id } });
    expect(fila.telefono).toBeNull();
  });

  it('transaccion() tambien registra quien hizo el cambio', async () => {
    const usuario = await crearUsuario(['ESTUDIANTE']);
    await ejecutarConContexto({ ip: '10.1.2.3', usuarioId: usuario.id }, async () => {
      await transaccion(async (tx) => {
        await tx.usuario.update({ where: { id: usuario.id }, data: { ciclo: 8 } });
      });
    });

    const fila = await ultimaAuditoria('usuarios', String(usuario.id));
    expect(fila).toMatchObject({ usuarioId: usuario.id, ip: '10.1.2.3', accion: 'ACTUALIZAR' });
  });

  it('las claves compuestas quedan como entidadId con ":"', async () => {
    const usuario = await crearUsuario(['TUTOR']);
    const fila = await prisma.auditoria.findFirst({
      where: { entidad: 'roles_usuario', entidadId: { startsWith: `${usuario.id}:TUTOR:` } },
    });
    expect(fila?.entidadId).toMatch(new RegExp(`^${usuario.id}:TUTOR:\\d{4}-\\d{2}-\\d{2}$`));
  });
});

// ---------------------------------------------------------------------------
// Cobertura del trigger: CLAUDE.md exige auditoria_cambios en toda tabla nueva.
// ---------------------------------------------------------------------------

/**
 * Las unicas tablas sin trigger, cada una con su motivo. Agregar una es una decision de
 * diseno que necesita motivo y revision: correlativos_solicitud se agrego aqui sin motivo y
 * el test dejo de ver que le faltaba el trigger.
 */
const SIN_AUDITORIA: Readonly<Record<string, string>> = {
  _prisma_migrations: 'Registro interno de Prisma Migrate: no son datos del dominio.',
  auditoria: 'Es la propia bitacora: se registraria a si misma (y es solo de insercion).',
  tokens_refresh:
    'Guarda hashes de tokens, que nunca deben llegar a la auditoria; login, renovacion y ' +
    'logout se auditan desde la API (ver "auditoria de sesiones").',
};

interface TablaRevisada {
  tabla: string;
  /** null si no tiene un trigger auditoria_cambios. */
  problema: string | null;
}

/**
 * Todas las tablas de la base (cualquier esquema que no sea del sistema, incluidas las
 * particionadas), leidas del catalogo, con lo que le falta a su trigger auditoria_cambios:
 * existir, estar habilitado, ser AFTER ... FOR EACH ROW sobre INSERT, UPDATE y DELETE, y
 * llamar a registrar_auditoria(). tgtype: 1 ROW, 2 BEFORE, 4 INSERT, 8 DELETE, 16 UPDATE,
 * 64 INSTEAD OF.
 */
async function revisarTriggers(
  cliente: ClienteTransaccion | typeof prisma,
): Promise<TablaRevisada[]> {
  return cliente.$queryRaw<TablaRevisada[]>`
    SELECT c.relname AS tabla,
      CASE
        WHEN t.oid IS NULL THEN 'sin trigger'
        WHEN t.tgenabled = 'D' THEN 'trigger deshabilitado'
        WHEN t.tgtype & 1 = 0 THEN 'no es FOR EACH ROW'
        WHEN t.tgtype & 66 <> 0 THEN 'no es AFTER'
        WHEN t.tgtype & 28 <> 28 THEN 'no cubre INSERT, UPDATE y DELETE'
        WHEN t.tgfoid <> 'registrar_auditoria'::regproc THEN 'no llama a registrar_auditoria'
      END AS problema
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    LEFT JOIN pg_trigger t ON t.tgrelid = c.oid AND t.tgname = 'auditoria_cambios'
    WHERE c.relkind IN ('r', 'p')
      AND NOT c.relispartition
      AND n.nspname NOT IN ('pg_catalog', 'information_schema')
      AND n.nspname NOT LIKE 'pg_toast%'
    ORDER BY c.relname`;
}

const conProblema = (tablas: TablaRevisada[]): string[] =>
  tablas
    .filter((t) => !(t.tabla in SIN_AUDITORIA) && t.problema !== null)
    .map((t) => `${t.tabla}: ${t.problema ?? ''}`);

describe('trigger auditoria_cambios en todas las tablas', () => {
  it('toda tabla del catalogo lo tiene bien puesto, salvo las excepciones con motivo', async () => {
    const tablas = await revisarTriggers(prisma);
    expect(tablas.length).toBeGreaterThan(20); // leyo el catalogo de verdad
    expect(conProblema(tablas)).toEqual([]);
  });

  it('cada excepcion existe, no tiene trigger y explica por que', async () => {
    const tablas = new Map((await revisarTriggers(prisma)).map((t) => [t.tabla, t.problema]));
    for (const [tabla, motivo] of Object.entries(SIN_AUDITORIA)) {
      expect(motivo.length, tabla).toBeGreaterThan(20);
      // Una excepcion de una tabla que ya no existe, o que ya tiene trigger, sobra.
      expect(tablas.get(tabla), tabla).toBe('sin trigger');
    }
  });

  it('detecta un trigger que falta o esta deshabilitado (y lo deshace)', async () => {
    const deshacer = new Error('deshacer');
    let encontrados: string[] = [];
    await expect(
      transaccion(async (tx) => {
        await tx.$executeRaw`DROP TRIGGER auditoria_cambios ON "correlativos_solicitud"`;
        await tx.$executeRaw`ALTER TABLE "plantillas" DISABLE TRIGGER auditoria_cambios`;
        encontrados = conProblema(await revisarTriggers(tx));
        throw deshacer; // la transaccion se revierte: el trigger vuelve
      }),
    ).rejects.toBe(deshacer);
    expect(encontrados).toEqual([
      'correlativos_solicitud: sin trigger',
      'plantillas: trigger deshabilitado',
    ]);
    expect(conProblema(await revisarTriggers(prisma))).toEqual([]);
  });
});

describe('auditoria de sesiones', () => {
  const app = appDePruebas();

  it('login y logout quedan registrados sin tokens', async () => {
    const usuario = await crearUsuario(['ESTUDIANTE']);
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: usuario.email, password: PASSWORD });
    const refresh = cookieDe(login.headers['set-cookie'], COOKIE_REFRESH) ?? '';
    const accessToken = login.body.data.accessToken as string;

    await request(app).post('/api/auth/logout').set('Cookie', `${COOKIE_REFRESH}=${refresh}`);

    const filas = await prisma.auditoria.findMany({
      where: { usuarioId: usuario.id, accion: { in: ['LOGIN', 'LOGOUT'] } },
      orderBy: { id: 'asc' },
    });
    expect(filas.map((f) => f.accion)).toEqual(['LOGIN', 'LOGOUT']);
    expect(filas[0]?.ip).toMatch(/127\.0\.0\.1|::1/);

    const texto = aTexto(filas);
    expect(texto).not.toContain(refresh);
    expect(texto).not.toContain(accessToken);
    expect(texto).not.toMatch(/password|hash/i);
  });
});
