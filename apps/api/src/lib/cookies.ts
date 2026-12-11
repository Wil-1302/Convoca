import type { Response } from 'express';
import { env } from '../config/env.js';
import { DURACION_REFRESH_MS } from './tokens.js';

export const COOKIE_REFRESH = 'convoca_refresh';

// Path /api/auth: el navegador solo envia el refresh a estas rutas, no a toda la API.
const opcionesCookie = {
  httpOnly: true,
  sameSite: 'strict',
  secure: env.NODE_ENV === 'production',
  path: '/api/auth',
} as const;

export function fijarRefresh(res: Response, refreshToken: string): void {
  res.cookie(COOKIE_REFRESH, refreshToken, { ...opcionesCookie, maxAge: DURACION_REFRESH_MS });
}

export function borrarRefresh(res: Response): void {
  res.clearCookie(COOKIE_REFRESH, opcionesCookie);
}

/**
 * Parsea la cabecera Cookie ("a=1; b=2"). Solo se usa para el refresh token, asi que
 * no hace falta cookie-parser. Un valor mal codificado se ignora en vez de fallar.
 */
export function leerCookies(cabecera: string | undefined): Record<string, string> {
  // Sin prototipo: una cookie llamada "__proto__" no puede alterar el objeto.
  const cookies = Object.create(null) as Record<string, string>;
  if (!cabecera) return cookies;

  for (const par of cabecera.split(';')) {
    const separador = par.indexOf('=');
    if (separador <= 0) continue;
    const nombre = par.slice(0, separador).trim();
    if (!nombre || Object.hasOwn(cookies, nombre)) continue;
    try {
      cookies[nombre] = decodeURIComponent(par.slice(separador + 1).trim());
    } catch {
      // Codificacion invalida: se descarta esta cookie.
    }
  }
  return cookies;
}
