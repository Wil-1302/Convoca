import { z } from 'zod';

/** Variables del agregador. Si falta una, no arranca. */
const esquemaEnv = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  // El correo de contacto del User-Agent lo configura el ADMIN en el panel (/admin/correo).
});

export type EnvAgregador = z.infer<typeof esquemaEnv>;

export function cargarEnv(fuente: NodeJS.ProcessEnv = process.env): EnvAgregador {
  const resultado = esquemaEnv.safeParse(fuente);
  if (!resultado.success) {
    const problemas = resultado.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Variables de entorno invalidas:\n${problemas.join('\n')}`);
  }
  return resultado.data;
}
