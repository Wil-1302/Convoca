import { defineConfig, devices } from '@playwright/test';
import {
  ALTO_MOVIL,
  ANCHO_MOVIL,
  BUZON_E2E,
  PUERTO_API_E2E,
  PUERTO_ESTATICO_E2E,
  PUERTO_WEB_E2E,
  URL_BD_E2E,
  URL_EXTERNA,
} from './entorno';

/**
 * El celular barato (make rendimiento): el mismo guion contra la web compilada y servida con
 * gzip, como en produccion. La CPU y la red se ralentizan en cada pagina (apoyo.ts).
 */
const CELULAR = Boolean(process.env.RENDIMIENTO);

/**
 * Prueba de punta a punta de la v1: levanta la API y la web contra una base propia
 * (`<base>_e2e`, recreada y sembrada en cada corrida) en puertos distintos de `make dev`.
 * Correr con `make e2e`. Las capturas de cada paso quedan en e2e/capturas/.
 * Con RENDIMIENTO=1 (make rendimiento) se suma el proyecto `celular-barato`.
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
    baseURL: URL_EXTERNA ?? `http://localhost:${PUERTO_WEB_E2E}`,
    // La demo local usa un certificado autofirmado.
    ignoreHTTPSErrors: URL_EXTERNA !== undefined,
    locale: 'es-PE',
    timezoneId: 'America/Lima',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'movil',
      testIgnore: 'carga.spec.ts',
      use: { ...devices['Pixel 7'], viewport: { width: ANCHO_MOVIL, height: ALTO_MOVIL } },
    },
    ...(CELULAR
      ? [
          {
            name: 'celular-barato',
            testMatch: ['carga.spec.ts', 'v1.spec.ts', 'padron.spec.ts'],
            // Con 2 s por peticion y la CPU 6x mas lenta, el guion entero tarda minutos.
            timeout: 30 * 60_000,
            expect: { timeout: 90_000 },
            use: {
              ...devices['Pixel 7'],
              viewport: { width: ANCHO_MOVIL, height: ALTO_MOVIL },
              baseURL: `http://localhost:${PUERTO_ESTATICO_E2E}`,
              actionTimeout: 90_000,
              navigationTimeout: 120_000,
            },
          },
        ]
      : []),
  ],
  webServer: URL_EXTERNA
    ? []
    : [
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
            CONVOCA_DEMO: 'false',
            CORREO_MODO: 'consola',
            CORREO_BUZON: BUZON_E2E,
            CORREO_CLAVE: Buffer.from('clave-del-e2e-de-32-bytes-exacta').toString('base64'),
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
        ...(CELULAR
          ? [
              {
                command: `npm run --workspace @convoca/web build && npx tsx e2e/servidor-estatico.ts ${PUERTO_ESTATICO_E2E} ${PUERTO_API_E2E}`,
                cwd: '..',
                url: `http://localhost:${PUERTO_ESTATICO_E2E}/entrar`,
                reuseExistingServer: false,
                timeout: 180_000,
                env: { NODE_ENV: 'production' },
              },
            ]
          : []),
      ],
});
