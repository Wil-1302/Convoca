import { z } from 'zod';

const booleano = z.enum(['true', 'false']).transform((valor) => valor === 'true');

/** Opcional, y una cadena vacia cuenta como sin definir. */
const opcional = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((valor) => (valor === '' ? undefined : valor), esquema.optional());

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
    // Codigos de registro y recuperacion: "smtp" los envia por correo; "consola" los escribe
    // en la consola de la API (solo desarrollo y tests: en produccion se rechaza); "ninguno"
    // no envia nada (solo la demo, y la demo solo con el).
    CORREO_MODO: z.enum(['smtp', 'consola', 'ninguno']),
    // Direccion publica de la web (sin / al final), para los enlaces de los correos:
    // "https://convoca.undac.edu.pe". En produccion, https.
    WEB_URL_PUBLICA: z
      .url({ protocol: /^https?$/, error: 'debe ser una URL http(s)' })
      .transform((url) => url.replace(/\/+$/, '')),
    // Solo con CORREO_MODO=smtp (ver la validacion de abajo).
    // compose.prod.yml las pasa vacias cuando no hay SMTP (la demo): vacia = sin definir.
    SMTP_HOST: opcional(z.string().trim().min(1)),
    SMTP_PORT: opcional(z.coerce.number().int().min(1).max(65535)),
    // true: TLS desde el inicio (puerto 465). false: STARTTLS (587), que nodemailer exige.
    SMTP_SECURE: opcional(booleano),
    SMTP_USER: opcional(z.string().min(1)),
    SMTP_PASSWORD: opcional(z.string().min(1)),
    // Remitente visible: "Convoca EFPISC <convoca@undac.edu.pe>"
    SMTP_REMITENTE: opcional(z.string().trim().min(3)),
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
    if (env.CORREO_MODO === 'smtp') {
      for (const clave of [
        'SMTP_HOST',
        'SMTP_PORT',
        'SMTP_SECURE',
        'SMTP_USER',
        'SMTP_PASSWORD',
        'SMTP_REMITENTE',
      ] as const) {
        if (env[clave] === undefined) {
          ctx.addIssue({
            code: 'custom',
            path: [clave],
            message: 'obligatoria con CORREO_MODO=smtp',
          });
        }
      }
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
