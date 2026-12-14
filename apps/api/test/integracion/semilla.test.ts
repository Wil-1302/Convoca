import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { esquemaCamposSchema } from '@convoca/compartido';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { verificarCadena } from '../../src/dominio/solicitudes/firma.js';
import { transicion, type Situacion } from '../../src/dominio/solicitudes/maquina-estados.js';
import { desconectarPrisma, prisma } from '../../src/lib/prisma.js';
import { contextoDeEnvio } from '../../src/modulos/solicitudes/solicitudes.service.js';
import { limpiarBase } from './ayudantes.js';

/**
 * La semilla no puede dejar filas en un estado al que la maquina no las dejaria llegar.
 * Se corren la semilla real y la demo (seed-demo.ts) sobre la base de pruebas y, para cada
 * solicitud, se rehace su camino con la maquina (enviar con los datos guardados y luego
 * sus decisiones en orden): debe terminar exactamente en el estado y el paso guardados.
 */

const raiz = new URL('../../../../', import.meta.url);

/** Variables de MinIO reales (la semilla sube adjuntos): las de .env, o las de ejemplo. */
function entornoDeLaSemilla(): NodeJS.ProcessEnv {
  const archivo = ['.env', '.env.example']
    .map((nombre) => fileURLToPath(new URL(nombre, raiz)))
    .find((ruta) => existsSync(ruta));
  const variables = archivo ? parseEnv(readFileSync(archivo, 'utf8')) : {};
  return {
    ...process.env,
    ...variables,
    NODE_ENV: 'development',
    DATABASE_URL: process.env.DATABASE_URL,
  };
}

async function reconstruir(solicitudId: number): Promise<Situacion> {
  const fila = await prisma.solicitud.findUniqueOrThrow({
    where: { id: solicitudId },
    select: {
      estado: true,
      enviadaEn: true,
      tipoTramite: { select: { pasos: true } },
      evento: { select: { fechaInicio: true } },
      reporte: { select: { id: true } },
      aprobaciones: { orderBy: { id: 'asc' } },
    },
  });

  let s: Situacion = { estado: 'BORRADOR', pasoActual: null, firmas: [] };
  if (fila.estado === 'BORRADOR') return s;

  s = transicion(s, 'enviar', await contextoDeEnvio(solicitudId));
  for (const aprobacion of fila.aprobaciones) {
    if (s.estado === 'OBSERVADA') s = transicion(s, 'reenviar', {});
    const comentario = aprobacion.comentario ?? '';
    if (aprobacion.decision === 'APROBADA') {
      s = transicion(s, 'aprobar', { pasos: fila.tipoTramite.pasos });
    } else if (aprobacion.decision === 'OBSERVADA') {
      s = transicion(s, 'observar', { comentario });
    } else {
      s = transicion(s, 'rechazar', { comentario });
    }
  }
  if (fila.estado === 'EN_CURSO' || fila.estado === 'CERRADA') {
    const fechaInicio = fila.evento?.fechaInicio ?? fila.enviadaEn ?? new Date(0);
    s = transicion(s, 'iniciar', { ahora: fechaInicio, fechaInicio });
  }
  if (fila.estado === 'CERRADA') {
    s = transicion(s, 'cerrar', { reporteEntregado: fila.reporte !== null });
  }
  return s;
}

const sembrar = (archivo: string, entorno = entornoDeLaSemilla()): void => {
  execFileSync('npx', ['tsx', '--conditions=convoca-fuente', `prisma/${archivo}`], {
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    env: entorno,
    stdio: 'pipe',
  });
};

beforeAll(async () => {
  await limpiarBase();
  sembrar('seed.ts');
  sembrar('seed-demo.ts');
}, 120_000);

afterAll(desconectarPrisma);

describe('semilla', () => {
  it('siembra solicitudes (si no, este test no prueba nada)', async () => {
    expect(await prisma.solicitud.count()).toBeGreaterThan(0);
  });

  it('la demo trae un semestre: 120 estudiantes y 40 solicitudes en todos los estados', async () => {
    const estudiantes = await prisma.usuario.count({
      where: { email: { endsWith: '@demo.convoca.test' }, codigoAlumno: { not: null } },
    });
    expect(estudiantes).toBe(120);
    const demo = await prisma.solicitud.groupBy({
      by: ['estado'],
      // La demo numera desde el 101 (TIPO-ANIO-000101); la base, desde el 1.
      where: { codigo: { contains: '-0001' } },
      _count: true,
    });
    expect(demo.reduce((suma, g) => suma + g._count, 0)).toBe(40);
    expect(new Set(demo.map((g) => g.estado))).toEqual(
      new Set([
        'BORRADOR',
        'ENVIADA',
        'EN_REVISION',
        'OBSERVADA',
        'RECHAZADA',
        'APROBADA',
        'EN_CURSO',
        'CERRADA',
      ]),
    );
  });

  it('la demo es idempotente: correrla otra vez no agrega solicitudes', async () => {
    const antes = await prisma.solicitud.count();
    sembrar('seed-demo.ts');
    expect(await prisma.solicitud.count()).toBe(antes);
  }, 60_000);

  it('la demo se niega a correr en produccion', () => {
    expect(() => {
      sembrar('seed-demo.ts', { ...entornoDeLaSemilla(), NODE_ENV: 'production' });
    }).toThrow();
  }, 60_000);

  it('en produccion, la demo (CONVOCA_DEMO=true) exige su propia contrasena', () => {
    const demo = { ...entornoDeLaSemilla(), NODE_ENV: 'production', CONVOCA_DEMO: 'true' };
    for (const DEMO_PASSWORD of ['', 'corta', 'Convoca2026!']) {
      expect(() => {
        sembrar('seed.ts', { ...demo, DEMO_PASSWORD });
      }, DEMO_PASSWORD).toThrow();
    }
  }, 90_000);

  it('las firmas de la demo forman una cadena intacta', async () => {
    const filas = await prisma.aprobacion.findMany({ orderBy: { id: 'asc' } });
    const porSolicitud = new Map<number, typeof filas>();
    for (const f of filas)
      porSolicitud.set(f.solicitudId, [...(porSolicitud.get(f.solicitudId) ?? []), f]);
    expect(porSolicitud.size).toBeGreaterThan(20);
    for (const [solicitudId, cadena] of porSolicitud) {
      expect(verificarCadena(cadena), `solicitud ${solicitudId}`).toBeNull();
    }
  });

  it('cada observacion sembrada marca al menos un campo, como exige la API', async () => {
    const observadas = await prisma.aprobacion.findMany({
      where: { decision: 'OBSERVADA' },
      select: { id: true, camposObservados: true },
    });
    expect(observadas.length).toBeGreaterThan(0);
    for (const o of observadas) expect(o.camposObservados, `firma ${o.id}`).not.toEqual([]);
  });

  it('cada solicitud esta en un estado al que la maquina la deja llegar', async () => {
    const solicitudes = await prisma.solicitud.findMany({
      select: { id: true, codigo: true, estado: true, pasoActual: true },
      orderBy: { id: 'asc' },
    });
    for (const solicitud of solicitudes) {
      const situacion = await reconstruir(solicitud.id);
      expect(
        { estado: situacion.estado, pasoActual: situacion.pasoActual },
        solicitud.codigo,
      ).toEqual({ estado: solicitud.estado, pasoActual: solicitud.pasoActual });
    }
  });

  it('los adjuntos de los datos son documentos de la misma solicitud', async () => {
    const solicitudes = await prisma.solicitud.findMany({
      select: {
        id: true,
        datos: true,
        documentos: { select: { id: true } },
        tipoTramite: { select: { esquemaCampos: true } },
      },
    });
    for (const s of solicitudes) {
      const ids = new Set(s.documentos.map((d) => d.id));
      const datos = s.datos as Record<string, unknown>;
      // Solo los campos de tipo archivo guardan ids de documentos; un "numero" es un dato.
      const archivos = esquemaCamposSchema
        .parse(s.tipoTramite.esquemaCampos)
        .filter((c) => c.tipo === 'archivo');
      for (const { clave } of archivos) {
        const valor = datos[clave];
        if (valor !== undefined) expect(ids.has(Number(valor)), `${s.id}.${clave}`).toBe(true);
      }
    }
  });

  it('el formulario de cada tipo de tramite es un esquemaCampos valido', async () => {
    const tipos = await prisma.tipoTramite.findMany();
    expect(tipos).toHaveLength(7);
    for (const tipo of tipos) {
      expect(esquemaCamposSchema.safeParse(tipo.esquemaCampos).success, tipo.codigo).toBe(true);
    }
  });

  it('el contador de codigos ya cuenta los codigos sembrados', async () => {
    const solicitudes = await prisma.solicitud.findMany({
      select: { codigo: true, tipoTramiteId: true },
    });
    for (const { codigo, tipoTramiteId } of solicitudes) {
      const [, anio, numero] = codigo.split('-').slice(-3);
      const contador = await prisma.correlativoSolicitud.findUniqueOrThrow({
        where: { tipoTramiteId_anio: { tipoTramiteId, anio: Number(anio) } },
      });
      expect(contador.ultimo).toBeGreaterThanOrEqual(Number(numero));
    }
  });
});
