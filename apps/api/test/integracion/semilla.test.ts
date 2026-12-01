import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { esquemaCamposSchema } from '@convoca/compartido';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { transicion, type Situacion } from '../../src/dominio/solicitudes/maquina-estados.js';
import { desconectarPrisma, prisma } from '../../src/lib/prisma.js';
import { contextoDeEnvio } from '../../src/modulos/solicitudes/solicitudes.service.js';
import { limpiarBase } from './ayudantes.js';

/**
 * La semilla no puede dejar filas en un estado al que la maquina no las dejaria llegar.
 * Se corre la semilla real sobre la base de pruebas y, para cada solicitud, se rehace su
 * camino con la maquina (enviar con los datos guardados y luego sus decisiones en
 * orden): debe terminar exactamente en el estado y el paso guardados.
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

beforeAll(async () => {
  await limpiarBase();
  execFileSync('npx', ['tsx', '--conditions=convoca-fuente', 'prisma/seed.ts'], {
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    env: entornoDeLaSemilla(),
    stdio: 'pipe',
  });
}, 60_000);

afterAll(desconectarPrisma);

describe('semilla', () => {
  it('siembra solicitudes (si no, este test no prueba nada)', async () => {
    expect(await prisma.solicitud.count()).toBeGreaterThan(0);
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
      select: { id: true, datos: true, documentos: { select: { id: true } } },
    });
    for (const s of solicitudes) {
      const ids = new Set(s.documentos.map((d) => d.id));
      const datos = s.datos as Record<string, unknown>;
      for (const valor of Object.values(datos)) {
        if (typeof valor === 'number') expect(ids.has(valor)).toBe(true);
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
