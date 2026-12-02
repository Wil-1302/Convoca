/**
 * Puertos y base de la prueba de punta a punta: distintos de los de `make dev`, para
 * poder correrla con el entorno de desarrollo levantado.
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const rutaEnv = fileURLToPath(new URL('../.env', import.meta.url));
if (!process.env.DATABASE_URL && existsSync(rutaEnv)) process.loadEnvFile(rutaEnv);

function urlE2e(): string {
  const url = new URL(
    process.env.DATABASE_URL ?? 'postgresql://convoca:convoca_dev@localhost:5433/convoca',
  );
  const base = url.pathname.slice(1).replace(/_(test|e2e)$/, '') || 'convoca';
  url.pathname = `/${base}_e2e`;
  return url.toString();
}

export const URL_BD_E2E = urlE2e();
export const PUERTO_API_E2E = 4100;
export const PUERTO_WEB_E2E = 5174;
export const CONTRASENA = 'Convoca2026!';
