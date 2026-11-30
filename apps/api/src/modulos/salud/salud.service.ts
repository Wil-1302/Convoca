import { env } from '../../config/env.js';
import { obtenerMinio, obtenerPool, obtenerRedis } from '../../lib/clientes.js';
import type { EstadoComponente, Salud } from './salud.schema.js';

const TIMEOUT_MS = 3000;

function conTimeout<T>(promesa: Promise<T>, ms: number): Promise<T> {
  let temporizador: NodeJS.Timeout | undefined;
  const limite = new Promise<never>((_, rechazar) => {
    temporizador = setTimeout(() => {
      rechazar(new Error(`Sin respuesta en ${ms} ms`));
    }, ms);
  });
  return Promise.race([promesa, limite]).finally(() => {
    clearTimeout(temporizador);
  });
}

/** Algunos errores de red (AggregateError de ECONNREFUSED) llegan sin mensaje. */
function describirError(error: unknown): string {
  if (error instanceof AggregateError && error.errors.length > 0) {
    return describirError(error.errors[0]);
  }
  if (error instanceof Error) {
    if (error.message) return error.message;
    if ('code' in error && typeof error.code === 'string') return error.code;
    return error.name;
  }
  return String(error);
}

async function verificar(chequeo: () => Promise<void>): Promise<EstadoComponente> {
  const inicio = performance.now();
  try {
    await conTimeout(chequeo(), TIMEOUT_MS);
    return { estado: 'ok', latenciaMs: Math.round(performance.now() - inicio) };
  } catch (error) {
    return {
      estado: 'error',
      latenciaMs: Math.round(performance.now() - inicio),
      detalle: describirError(error),
    };
  }
}

async function verificarPostgres(): Promise<void> {
  await obtenerPool().query('SELECT 1');
}

async function verificarRedis(): Promise<void> {
  await obtenerRedis().ping();
}

async function verificarMinio(): Promise<void> {
  const existe = await obtenerMinio().bucketExists(env.MINIO_BUCKET);
  if (!existe) throw new Error(`El bucket "${env.MINIO_BUCKET}" no existe`);
}

export async function obtenerSalud(): Promise<Salud> {
  const [postgres, redis, minio] = await Promise.all([
    verificar(verificarPostgres),
    verificar(verificarRedis),
    verificar(verificarMinio),
  ]);
  const todoOk = [postgres, redis, minio].every((c) => c.estado === 'ok');

  return {
    estado: todoOk ? 'ok' : 'degradado',
    timestamp: new Date().toISOString(),
    componentes: { postgres, redis, minio },
  };
}
