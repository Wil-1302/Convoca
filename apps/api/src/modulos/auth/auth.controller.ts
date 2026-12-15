import type { Request, Response } from 'express';
import { AppError } from '../../lib/app-error.js';
import { borrarRefresh, fijarRefresh } from '../../lib/cookies.js';
import { responder } from '../../lib/respuesta.js';
import { DURACION_ACCESS_S } from '../../lib/tokens.js';
import {
  COOKIE_REFRESH,
  type CambiarMiContrasena,
  type CookiesRefresh,
  type Login,
} from './auth.schema.js';
import {
  cambiarMiContrasena,
  cerrarSesion,
  iniciarSesion,
  obtenerPerfil,
  renovarSesion,
} from './auth.service.js';

const refreshDe = (req: Request): string | undefined =>
  (req.cookies as CookiesRefresh)[COOKIE_REFRESH];

export async function postLogin(req: Request, res: Response): Promise<void> {
  const { accessToken, refreshToken, usuario } = await iniciarSesion(req.body as Login);
  fijarRefresh(res, refreshToken);
  responder(res, { accessToken, tipo: 'Bearer', expiraEnSegundos: DURACION_ACCESS_S, usuario });
}

export async function postRefresh(req: Request, res: Response): Promise<void> {
  try {
    const { accessToken, refreshToken, usuario } = await renovarSesion(refreshDe(req));
    fijarRefresh(res, refreshToken);
    responder(res, { accessToken, tipo: 'Bearer', expiraEnSegundos: DURACION_ACCESS_S, usuario });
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

/** La sesion cambia (las demas se cierran): como un login, con su cookie nueva. */
export async function postMiContrasena(req: Request, res: Response): Promise<void> {
  if (!req.usuario) throw AppError.noAutenticado();
  const { accessToken, refreshToken, usuario } = await cambiarMiContrasena(
    req.usuario.id,
    req.body as CambiarMiContrasena,
  );
  fijarRefresh(res, refreshToken);
  responder(res, { accessToken, tipo: 'Bearer', expiraEnSegundos: DURACION_ACCESS_S, usuario });
}

export async function getYo(req: Request, res: Response): Promise<void> {
  if (!req.usuario) throw AppError.noAutenticado();
  responder(res, await obtenerPerfil(req.usuario.id));
}
