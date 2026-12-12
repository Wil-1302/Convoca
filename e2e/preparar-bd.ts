/**
 * Base de la prueba de punta a punta: borra y recrea `<base>_e2e`, le aplica las
 * migraciones y la siembra. Nunca toca la base de desarrollo. La corre Playwright antes
 * de levantar la API (ver playwright.config.ts).
 */
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { BUZON_E2E, URL_BD_E2E } from './entorno';

rmSync(BUZON_E2E, { force: true });

const destino = new URL(URL_BD_E2E);
const nombre = destino.pathname.slice(1);
if (!nombre.endsWith('_e2e')) throw new Error(`Solo se recrea una base *_e2e, no "${nombre}"`);

const mantenimiento = new URL(URL_BD_E2E);
mantenimiento.pathname = '/postgres';
mantenimiento.search = '';
const cliente = new pg.Client({ connectionString: mantenimiento.toString() });
await cliente.connect();
try {
  await cliente.query(`DROP DATABASE IF EXISTS "${nombre}" WITH (FORCE)`);
  await cliente.query(`CREATE DATABASE "${nombre}"`);
} finally {
  await cliente.end();
}

const api = fileURLToPath(new URL('../apps/api', import.meta.url));
const env = { ...process.env, DATABASE_URL: URL_BD_E2E };
execFileSync('npx', ['prisma', 'migrate', 'deploy'], { cwd: api, env, stdio: 'pipe' });
execFileSync('npx', ['prisma', 'db', 'seed'], { cwd: api, env, stdio: 'pipe' });
// La base no trae estudiantes: el de prueba (estudiante@convoca.test) y el semestre de demo
// son de seed-demo.ts, solo para tests y demos.
execFileSync('npx', ['tsx', '--conditions=convoca-fuente', 'prisma/seed-demo.ts'], {
  cwd: api,
  env,
  stdio: 'pipe',
});
console.log(`[e2e] base ${nombre} recreada, migrada y sembrada`);
