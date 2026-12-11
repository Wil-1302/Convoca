import { describe, expect, it } from 'vitest';
import { EnvInvalidoError, parsearEnv } from '../src/config/env.js';

const valido = {
  NODE_ENV: 'development',
  API_PORT: '4000',
  DATABASE_URL: 'postgresql://u:p@localhost:5433/db',
  REDIS_URL: 'redis://localhost:6379',
  MINIO_ENDPOINT: 'localhost',
  MINIO_PORT: '9000',
  MINIO_USE_SSL: 'false',
  MINIO_ACCESS_KEY: 'clave',
  MINIO_SECRET_KEY: 'secreto-largo',
  MINIO_BUCKET: 'convoca',
  JWT_SECRET: 'x'.repeat(32),
  VENCER_PASOS_OPCIONALES: 'true',
  CORREO_MODO: 'consola',
};

describe('parsearEnv', () => {
  it('acepta un entorno completo y coerciona tipos', () => {
    const env = parsearEnv(valido);
    expect(env.API_PORT).toBe(4000);
    expect(env.MINIO_USE_SSL).toBe(false);
    expect(env.VENCER_PASOS_OPCIONALES).toBe(true);
  });

  it('rechaza si falta cualquier variable', () => {
    for (const clave of Object.keys(valido)) {
      const incompleto = Object.fromEntries(Object.entries(valido).filter(([k]) => k !== clave));
      expect(() => parsearEnv(incompleto), clave).toThrow(EnvInvalidoError);
    }
  });

  it('rechaza un JWT_SECRET corto', () => {
    expect(() => parsearEnv({ ...valido, JWT_SECRET: 'corto' })).toThrow(EnvInvalidoError);
  });

  it('rechaza una URL de base de datos que no es postgres', () => {
    expect(() => parsearEnv({ ...valido, DATABASE_URL: 'mysql://u:p@h/db' })).toThrow(
      EnvInvalidoError,
    );
  });
});
