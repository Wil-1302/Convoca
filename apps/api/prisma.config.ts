import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, env } from 'prisma/config';

// El .env vive en la raiz del monorepo. En CI/produccion las variables ya vienen
// del entorno y el archivo puede no existir.
const rutaEnv = fileURLToPath(new URL('../../.env', import.meta.url));
if (!process.env.DATABASE_URL && existsSync(rutaEnv)) {
  process.loadEnvFile(rutaEnv);
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx --conditions=convoca-fuente prisma/seed.ts',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
