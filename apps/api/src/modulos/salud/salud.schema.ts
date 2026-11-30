import { z } from 'zod';

export const estadoComponenteSchema = z.object({
  estado: z.enum(['ok', 'error']),
  latenciaMs: z.number().int().nonnegative(),
  detalle: z.string().optional(),
});

export const saludSchema = z.object({
  estado: z.enum(['ok', 'degradado']),
  timestamp: z.iso.datetime(),
  componentes: z.object({
    postgres: estadoComponenteSchema,
    redis: estadoComponenteSchema,
    minio: estadoComponenteSchema,
  }),
});

export type EstadoComponente = z.infer<typeof estadoComponenteSchema>;
export type Salud = z.infer<typeof saludSchema>;
