import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defaultServerConditions } from 'vite';
import { defineConfig } from 'vitest/config';

// Igual que la API: unitarios sin servicios e integracion contra una base propia,
// <base>_agregador_test, creada y migrada por el mismo globalSetup de la API.
// Ningun test toca la red: las fuentes leen fixtures de test/fixtures.
const rutaEnv = fileURLToPath(new URL('../../.env', import.meta.url));
if (!process.env.DATABASE_URL && existsSync(rutaEnv)) {
  process.loadEnvFile(rutaEnv);
}

function urlBaseDePruebas(): string {
  const url = new URL(
    process.env.DATABASE_URL ?? 'postgresql://convoca:convoca_dev@localhost:5433/convoca',
  );
  const nombre = (url.pathname.slice(1) || 'convoca').replace(/_test$/, '');
  url.pathname = `/${nombre}_agregador_test`;
  return url.toString();
}

export default defineConfig({
  resolve: { conditions: ['convoca-fuente', ...defaultServerConditions] },
  ssr: { resolve: { conditions: ['convoca-fuente', ...defaultServerConditions] } },
  test: {
    environment: 'node',
    env: {
      DATABASE_URL: urlBaseDePruebas(),
      AGREGADOR_CONTACTO: 'pruebas@example.org',
    },
    projects: [
      { extends: true, test: { name: 'unitarios', include: ['test/*.test.ts'] } },
      {
        extends: true,
        test: {
          name: 'integracion',
          include: ['test/integracion/**/*.test.ts'],
          globalSetup: ['../api/test/integracion/preparar-bd.ts'],
          fileParallelism: false,
        },
      },
    ],
  },
});
