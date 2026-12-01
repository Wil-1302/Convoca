import { z } from 'zod';
import type { RolUsuario } from '../../generated/prisma/client.js';

export const COOKIE_REFRESH = 'convoca_refresh';

export const loginSchema = z.object({
  // Sin validar formato de email: un formato invalido simplemente no existe, y la
  // respuesta debe ser la misma que para cualquier credencial incorrecta.
  email: z.string().trim().toLowerCase().min(1).max(150),
  password: z.string().min(1).max(200),
});

/** El refresh es opcional en el esquema: si falta, el servicio responde 401, no 400. */
export const cookiesRefreshSchema = z.object({
  [COOKIE_REFRESH]: z.string().min(1).max(200).optional(),
});

export type Login = z.infer<typeof loginSchema>;
export type CookiesRefresh = z.infer<typeof cookiesRefreshSchema>;

/** Lo que auth.ts deja en req.usuario. Solo roles vigentes hoy. */
export interface UsuarioAutenticado {
  id: number;
  roles: RolUsuario[];
}

export interface RolVigente {
  rol: RolUsuario;
  vigenteDesde: string; // YYYY-MM-DD
  vigenteHasta: string | null;
}

export interface PerfilUsuario {
  id: number;
  nombres: string;
  apellidos: string;
  email: string;
  codigoAlumno: string | null;
  ciclo: number | null;
  telefono: string | null;
  fotoUrl: string | null;
  roles: RolVigente[];
}

export interface SesionEmitida {
  accessToken: string;
  refreshToken: string;
}
