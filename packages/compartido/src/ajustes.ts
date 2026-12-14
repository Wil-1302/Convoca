import { z } from 'zod';

/** Lo que la web necesita saber de esta instalacion antes de que nadie entre. */
export const ajustesSchema = z.object({
  /** Version de demostracion: la web muestra la franja y cierra el registro. */
  demo: z.boolean(),
});

export type Ajustes = z.infer<typeof ajustesSchema>;
