import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import type { TestProject } from 'vitest/node';

/**
 * Se ejecuta una vez antes de los tests de integracion: crea la base de pruebas si no
 * existe y le aplica las migraciones (prisma migrate deploy, sin semilla).
 */
export default async function prepararBaseDePruebas(proyecto: TestProject): Promise<void> {
  // El globalSetup corre en el proceso principal: test.env no esta en process.env.
  const url = proyecto.config.env.DATABASE_URL;
  if (!url) throw new Error('Falta DATABASE_URL (la define vitest.config.ts)');

  const destino = new URL(url);
  const nombre = destino.pathname.slice(1);
  if (!nombre.endsWith('_test')) {
    throw new Error(`Los tests de integracion solo corren sobre una base *_test, no "${nombre}"`);
  }

  const mantenimiento = new URL(url);
  mantenimiento.pathname = '/postgres';
  const cliente = new pg.Client({ connectionString: mantenimiento.toString() });
  try {
    await cliente.connect();
  } catch (error) {
    throw new Error(
      `No se pudo conectar a PostgreSQL en ${destino.host}. Levanta la infraestructura con ` +
        '`make infra` antes de correr los tests de integracion.',
      { cause: error },
    );
  }
  try {
    const { rowCount } = await cliente.query('SELECT 1 FROM pg_database WHERE datname = $1', [
      nombre,
    ]);
    if (rowCount === 0) await cliente.query(`CREATE DATABASE "${nombre}"`);
  } finally {
    await cliente.end();
  }

  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
}
