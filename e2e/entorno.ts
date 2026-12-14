/**
 * Puertos y base de la prueba de punta a punta: distintos de los de `make dev`, para
 * poder correrla con el entorno de desarrollo levantado.
 */
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
/** La web compilada (servidor-estatico.ts), para el perfil del celular barato. */
export const PUERTO_ESTATICO_E2E = 5175;
/**
 * Contra una instalacion ya levantada (p. ej. la demo: E2E_URL=https://localhost:8443) en lugar
 * de levantar API y web propias. Con su contrasena (E2E_CONTRASENA, la DEMO_PASSWORD). Solo
 * para el guion v1: escribe datos en esa instalacion.
 */
export const URL_EXTERNA = process.env.E2E_URL;
export const CONTRASENA = process.env.E2E_CONTRASENA ?? 'Convoca2026!';

/** El ancho de la mayoria de los Android baratos (no el de 375 de los iPhone). */
export const ANCHO_MOVIL = 360;
export const ALTO_MOVIL = 780;

/**
 * Buzon de la prueba: la API (CORREO_BUZON) anota cada correo aqui, una linea JSON por
 * mensaje, y la prueba lee de ahi el codigo que "recibe" el estudiante. preparar-bd.ts lo
 * vacia en cada corrida.
 */
export const BUZON_E2E = join(tmpdir(), 'convoca-e2e-buzon.jsonl');
