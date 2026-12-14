import { z } from 'zod';
import type { RolUsuario } from '@convoca/compartido';

// Compartidos con la web.
export {
  cambiarMiContrasenaSchema,
  loginSchema,
  type CambiarMiContrasena,
  type Login,
  type PerfilUsuario,
  type RolVigente,
} from '@convoca/compartido';

import { COOKIE_REFRESH } from '../../lib/cookies.js';

export { COOKIE_REFRESH };

/** El refresh es opcional en el esquema: si falta, el servicio responde 401, no 400. */
export const cookiesRefreshSchema = z.object({
  [COOKIE_REFRESH]: z.string().min(1).max(200).optional(),
});

export type CookiesRefresh = z.infer<typeof cookiesRefreshSchema>;

/** Lo que auth.ts deja en req.usuario. Solo roles vigentes hoy. */
export interface UsuarioAutenticado {
  id: number;
  roles: RolUsuario[];
  /** Todavia con la contrasena que le asigno el admin: solo puede cambiarla. */
  debeCambiarContrasena: boolean;
}

export interface SesionEmitida {
  accessToken: string;
  refreshToken: string;
}
