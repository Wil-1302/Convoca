import { z } from 'zod';

const booleano = z.enum(['true', 'false']).transform((valor) => valor === 'true');

/**
 * Todas las variables son obligatorias: no hay valores por defecto.
 * Si falta o es invalida una sola, el proceso termina antes de levantar el servidor.
 */
export const esquemaEnv = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),
  API_PORT: z.coerce.number().int().min(1).max(65535),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  MINIO_ENDPOINT: z.string().min(1),
  MINIO_PORT: z.coerce.number().int().min(1).max(65535),
  MINIO_USE_SSL: booleano,
  MINIO_ACCESS_KEY: z.string().min(1),
  MINIO_SECRET_KEY: z.string().min(8),
  MINIO_BUCKET: z.string().min(3),
  // Firma HS256 de los access tokens. Generar con: openssl rand -base64 48
  JWT_SECRET: z.string().min(32, 'debe tener al menos 32 caracteres'),
  // La API omite cada 15 min los pasos opcionales vencidos. Provisional: pasara al worker.
  VENCER_PASOS_OPCIONALES: booleano,
});

export type Env = z.infer<typeof esquemaEnv>;

export class EnvInvalidoError extends Error {
  constructor(public readonly problemas: string[]) {
    super(`Variables de entorno invalidas:\n${problemas.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'EnvInvalidoError';
  }
}

export function parsearEnv(fuente: NodeJS.ProcessEnv): Env {
  const resultado = esquemaEnv.safeParse(fuente);
  if (!resultado.success) {
    const problemas = resultado.error.issues.map(
      (issue) => `${issue.path.join('.') || '(raiz)'}: ${issue.message}`,
    );
    throw new EnvInvalidoError(problemas);
  }
  return resultado.data;
}

function cargarEnv(): Env {
  try {
    return parsearEnv(process.env);
  } catch (error) {
    if (error instanceof EnvInvalidoError) {
      console.error(error.message);
      console.error('Revisa tu archivo .env (plantilla: .env.example).');
      process.exit(1);
    }
    throw error;
  }
}

export const env: Env = cargarEnv();
