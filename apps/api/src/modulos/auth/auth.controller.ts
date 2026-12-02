import type { Request, Response } from 'express';
import { env } from '../../config/env.js';
import { AppError } from '../../lib/app-error.js';
import { responder } from '../../lib/respuesta.js';
import { DURACION_ACCESS_S, DURACION_REFRESH_MS } from '../../lib/tokens.js';
import { COOKIE_REFRESH, type CookiesRefresh, type Login } from './auth.schema.js';
import { cerrarSesion, iniciarSesion, obtenerPerfil, renovarSesion } from './auth.service.js';

// Path /api/auth: el navegador solo envia el refresh a estas rutas, no a toda la API.
const opcionesCookie = {
  httpOnly: true,
  sameSite: 'strict',
  secure: env.NODE_ENV === 'production',
  path: '/api/auth',
} as const;

function fijarRefresh(res: Response, refreshToken: string): void {
  res.cookie(COOKIE_REFRESH, refreshToken, { ...opcionesCookie, maxAge: DURACION_REFRESH_MS });
}

function borrarRefresh(res: Response): void {
  res.clearCookie(COOKIE_REFRESH, opcionesCookie);
}

const refreshDe = (req: Request): string | undefined =>
  (req.cookies as CookiesRefresh)[COOKIE_REFRESH];

export async function postLogin(req: Request, res: Response): Promise<void> {
  const { accessToken, refreshToken, usuario } = await iniciarSesion(req.body as Login);
  fijarRefresh(res, refreshToken);
  responder(res, { accessToken, tipo: 'Bearer', expiraEnSegundos: DURACION_ACCESS_S, usuario });
}

export async function postRefresh(req: Request, res: Response): Promise<void> {
  try {
    const { accessToken, refreshToken } = await renovarSesion(refreshDe(req));
    fijarRefresh(res, refreshToken);
    responder(res, { accessToken, tipo: 'Bearer', expiraEnSegundos: DURACION_ACCESS_S });
  } catch (error) {
    // Un refresh rechazado ya no sirve: se borra la cookie y el error sigue su curso.
    if (error instanceof AppError && error.status === 401) borrarRefresh(res);
    throw error;
  }
}

export async function postLogout(req: Request, res: Response): Promise<void> {
  await cerrarSesion(refreshDe(req));
  borrarRefresh(res);
  responder(res, { sesionCerrada: true });
}

export async function getYo(req: Request, res: Response): Promise<void> {
  if (!req.usuario) throw AppError.noAutenticado();
  responder(res, await obtenerPerfil(req.usuario.id));
}
