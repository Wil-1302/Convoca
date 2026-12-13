import { defineConfig, devices } from '@playwright/test';
import { BUZON_E2E, PUERTO_API_E2E, PUERTO_WEB_E2E, URL_BD_E2E } from './entorno';

/**
 * Prueba de punta a punta de la v1: levanta la API y la web contra una base propia
 * (`<base>_e2e`, recreada y sembrada en cada corrida) en puertos distintos de `make dev`.
 * Correr con `make e2e`. Las capturas de cada paso quedan en e2e/capturas/.
 */
export default defineConfig({
  testDir: '.',
  outputDir: './resultados',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PUERTO_WEB_E2E}`,
    locale: 'es-PE',
    timezoneId: 'America/Lima',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'movil', use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 } } },
  ],
  webServer: [
    {
      command:
        'npx tsx e2e/preparar-bd.ts && npx tsx --conditions=convoca-fuente --env-file=.env apps/api/src/index.ts',
      cwd: '..',
      url: `http://localhost:${PUERTO_API_E2E}/api/salud`,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'pipe',
      env: {
        DATABASE_URL: URL_BD_E2E,
        API_PORT: String(PUERTO_API_E2E),
        VENCER_PASOS_OPCIONALES: 'false',
        CORREO_MODO: 'consola',
        CORREO_BUZON: BUZON_E2E,
        WEB_URL_PUBLICA: `http://localhost:${PUERTO_WEB_E2E}`,
      },
    },
    {
      command: `npm run --workspace @convoca/web dev -- --port ${PUERTO_WEB_E2E} --strictPort`,
      cwd: '..',
      url: `http://localhost:${PUERTO_WEB_E2E}/entrar`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { API_PORT: String(PUERTO_API_E2E), WEB_PORT: String(PUERTO_WEB_E2E) },
    },
  ],
});
