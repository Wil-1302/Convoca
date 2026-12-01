import { z } from 'zod';

/** Variables del agregador. Si falta una, no arranca. */
const esquemaEnv = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  // Va en el User-Agent de cada peticion, para que un sitio pueda escribirnos.
  // Debe ser un buzon institucional que alguien lea.
  AGREGADOR_CONTACTO: z.email(),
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
