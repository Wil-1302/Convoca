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
  CONVOCA_DEMO: 'false',
  CORREO_MODO: 'consola',
  WEB_URL_PUBLICA: 'http://localhost:5173',
  CORREO_CLAVE: Buffer.alloc(32, 7).toString('base64'),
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

  it('WEB_URL_PUBLICA: una URL http(s), sin / al final, y con https en produccion', () => {
    expect(
      parsearEnv({ ...valido, WEB_URL_PUBLICA: 'http://localhost:5173/' }).WEB_URL_PUBLICA,
    ).toBe('http://localhost:5173');
    expect(() => parsearEnv({ ...valido, WEB_URL_PUBLICA: 'convoca.pe' })).toThrow(
      EnvInvalidoError,
    );
    const produccion = {
      ...valido,
      NODE_ENV: 'production',
      CORREO_MODO: 'smtp',
    };
    expect(() => parsearEnv({ ...produccion, WEB_URL_PUBLICA: 'http://convoca.pe' })).toThrow(
      EnvInvalidoError,
    );
    expect(
      parsearEnv({ ...produccion, WEB_URL_PUBLICA: 'https://convoca.pe' }).WEB_URL_PUBLICA,
    ).toBe('https://convoca.pe');
  });

  it('arranca con CORREO_MODO=smtp sin ningun dato del servidor de correo (va en el panel)', () => {
    const env = parsearEnv({
      ...valido,
      NODE_ENV: 'production',
      CORREO_MODO: 'smtp',
      WEB_URL_PUBLICA: 'https://convoca.pe',
    });
    expect(env.CORREO_MODO).toBe('smtp');
  });

  it('CORREO_CLAVE: exactamente 32 bytes en base64', () => {
    expect(() =>
      parsearEnv({ ...valido, CORREO_CLAVE: Buffer.alloc(16).toString('base64') }),
    ).toThrow(EnvInvalidoError);
  });

  it('la demo va sin correos, y sin correos solo la demo', () => {
    const demo = { ...valido, NODE_ENV: 'production', WEB_URL_PUBLICA: 'https://demo.pe' };
    expect(parsearEnv({ ...demo, CONVOCA_DEMO: 'true', CORREO_MODO: 'ninguno' })).toMatchObject({
      CONVOCA_DEMO: true,
      CORREO_MODO: 'ninguno',
    });
    expect(() => parsearEnv({ ...demo, CONVOCA_DEMO: 'true', CORREO_MODO: 'smtp' })).toThrow(
      EnvInvalidoError,
    );
    expect(() => parsearEnv({ ...valido, CORREO_MODO: 'ninguno' })).toThrow(EnvInvalidoError);
  });
});
