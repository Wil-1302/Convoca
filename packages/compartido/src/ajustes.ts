import { z } from 'zod';

/** Lo que la web necesita saber de esta instalacion antes de que nadie entre. */
export const ajustesSchema = z.object({
  /** Version de demostracion: la web muestra la franja y cierra el registro. */
  demo: z.boolean(),
  /**
   * Hay un servidor de correo probado: el registro y «Olvidé mi contraseña» van con codigo.
   * Sin el, el registro espera la aprobacion de un ADMIN y la contrasena la restablece el.
   */
  correo: z.boolean(),
});

export type Ajustes = z.infer<typeof ajustesSchema>;
