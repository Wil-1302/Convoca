import { Client as MinioClient } from 'minio';
import { Redis } from 'ioredis';
import pg from 'pg';
import { env } from '../config/env.js';

/**
 * Clientes de infraestructura, creados bajo demanda (nada se conecta al importar).
 * Postgres se accede aqui con `pg` solo para la verificacion de salud; el acceso a
 * datos del dominio sera via Prisma, exclusivamente desde los servicios.
 */
let pool: pg.Pool | undefined;
let redis: Redis | undefined;
let minio: MinioClient | undefined;

export function obtenerPool(): pg.Pool {
  pool ??= new pg.Pool({
    connectionString: env.DATABASE_URL,
    max: 2,
    connectionTimeoutMillis: 2000,
  });
  return pool;
}

export function obtenerRedis(): Redis {
  if (!redis) {
    redis = new Redis(env.REDIS_URL, {
      // Fallar rapido si Redis no esta disponible en vez de encolar comandos.
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
    });
    // Sin este listener ioredis emite errores no manejados en cada reintento.
    redis.on('error', () => undefined);
  }
  return redis;
}

export function obtenerMinio(): MinioClient {
  minio ??= new MinioClient({
    endPoint: env.MINIO_ENDPOINT,
    port: env.MINIO_PORT,
    useSSL: env.MINIO_USE_SSL,
    accessKey: env.MINIO_ACCESS_KEY,
    secretKey: env.MINIO_SECRET_KEY,
  });
  return minio;
}

export async function cerrarClientes(): Promise<void> {
  await Promise.allSettled([pool?.end(), redis?.quit()]);
  pool = undefined;
  redis = undefined;
  minio = undefined;
}
