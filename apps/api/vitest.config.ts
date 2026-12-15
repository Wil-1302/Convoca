import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defaultServerConditions } from 'vite';
import { defineConfig } from 'vitest/config';

// Los tests unitarios no se conectan a nada. Los de integracion (test/integracion)
// usan una base aparte, <base>_test, en el mismo PostgreSQL de `make infra`: se crea
// y se migra sola antes de correrlos (test/integracion/preparar-bd.ts).
const rutaEnv = fileURLToPath(new URL('../../.env', import.meta.url));
if (!process.env.DATABASE_URL && existsSync(rutaEnv)) {
  process.loadEnvFile(rutaEnv);
}

function urlBaseDePruebas(): string {
  const url = new URL(
    process.env.DATABASE_URL ?? 'postgresql://convoca:convoca_dev@localhost:5433/convoca',
  );
  const nombre = url.pathname.slice(1) || 'convoca';
  url.pathname = `/${nombre.endsWith('_test') ? nombre : `${nombre}_test`}`;
  return url.toString();
}

export default defineConfig({
  // @convoca/compartido desde su fuente (ver packages/compartido/package.json).
  resolve: { conditions: ['convoca-fuente', ...defaultServerConditions] },
  ssr: { resolve: { conditions: ['convoca-fuente', ...defaultServerConditions] } },
  test: {
    environment: 'node',
    env: {
      NODE_ENV: 'test',
      API_PORT: '4000',
      DATABASE_URL: urlBaseDePruebas(),
      REDIS_URL: 'redis://localhost:6379',
      MINIO_ENDPOINT: 'localhost',
      MINIO_PORT: '9000',
      MINIO_USE_SSL: 'false',
      MINIO_ACCESS_KEY: 'test',
      MINIO_SECRET_KEY: 'test-secret',
      MINIO_BUCKET: 'convoca',
      JWT_SECRET: 'secreto-de-pruebas-de-al-menos-32-caracteres',
      VENCER_PASOS_OPCIONALES: 'false',
      CONVOCA_DEMO: 'false',
      CORREO_MODO: 'consola',
      WEB_URL_PUBLICA: 'http://localhost:5173',
      CORREO_CLAVE: 'Y2xhdmUtZGUtcHJ1ZWJhcy0zMi1ieXRlcy1leGFjdG8=',
    },
    projects: [
      { extends: true, test: { name: 'unitarios', include: ['test/*.test.ts'] } },
      {
        extends: true,
        test: {
          name: 'integracion',
          include: ['test/integracion/**/*.test.ts'],
          globalSetup: ['test/integracion/preparar-bd.ts'],
          // Comparten la base: un archivo a la vez.
          fileParallelism: false,
        },
      },
    ],
  },
});
