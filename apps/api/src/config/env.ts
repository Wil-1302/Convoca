import { z } from 'zod';

const booleano = z.enum(['true', 'false']).transform((valor) => valor === 'true');

/**
 * Todas las variables son obligatorias: no hay valores por defecto.
 * Si falta o es invalida una sola, el proceso termina antes de levantar el servidor.
 */
export const esquemaEnv = z
  .object({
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
    // Version de demostracion: datos inventados, registro cerrado y sin correos. Permite la
    // semilla demo en produccion y la web muestra una franja que lo dice.
    CONVOCA_DEMO: booleano,
    // Como salen los correos: "smtp" con el servidor que el ADMIN configura en el panel
    // (mientras no haya uno probado, el registro pasa por su aprobacion); "consola" los
    // escribe en la consola de la API (solo desarrollo y tests: en produccion se rechaza);
    // "ninguno" no envia nada (solo la demo, y la demo solo con el).
    CORREO_MODO: z.enum(['smtp', 'consola', 'ninguno']),
    // Direccion publica de la web (sin / al final), para los enlaces de los correos:
    // "https://convoca.undac.edu.pe". En produccion, https.
    WEB_URL_PUBLICA: z
      .url({ protocol: /^https?$/, error: 'debe ser una URL http(s)' })
      .transform((url) => url.replace(/\/+$/, '')),
    // Clave (32 bytes en base64) con la que se cifra la contrasena SMTP que el ADMIN guarda
    // en el panel (/admin/correo). Vive solo aqui. Generar con: openssl rand -base64 32
    CORREO_CLAVE: z
      .string()
      .refine((v) => Buffer.from(v, 'base64').length === 32, 'deben ser 32 bytes en base64'),
    // Opcional, nunca en produccion: archivo donde ademas se anota cada correo (una linea JSON
    // por mensaje). Lo usa el e2e para leer el codigo que "recibe" el estudiante.
    CORREO_BUZON: z.string().trim().min(1).optional(),
  })
  .superRefine((env, ctx) => {
    if (env.CONVOCA_DEMO && env.CORREO_MODO !== 'ninguno') {
      ctx.addIssue({
        code: 'custom',
        path: ['CORREO_MODO'],
        message: 'la demo no envia correos: usa "ninguno"',
      });
    }
    if (!env.CONVOCA_DEMO && env.CORREO_MODO === 'ninguno') {
      ctx.addIssue({
        code: 'custom',
        path: ['CORREO_MODO'],
        message: '"ninguno" es solo para la demo (CONVOCA_DEMO=true)',
      });
    }
    if (env.CORREO_MODO === 'consola' && env.NODE_ENV === 'production') {
      ctx.addIssue({
        code: 'custom',
        path: ['CORREO_MODO'],
        message: 'en produccion los codigos se envian por correo: usa "smtp"',
      });
    }
    if (env.NODE_ENV === 'production' && !env.WEB_URL_PUBLICA.startsWith('https://')) {
      ctx.addIssue({
        code: 'custom',
        path: ['WEB_URL_PUBLICA'],
        message: 'en produccion los enlaces de los correos van con https',
      });
    }
    if (env.CORREO_BUZON !== undefined && env.NODE_ENV === 'production') {
      ctx.addIssue({ code: 'custom', path: ['CORREO_BUZON'], message: 'no se usa en produccion' });
    }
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
