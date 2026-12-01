import type { RequestHandler } from 'express';
import { AppError } from '../lib/app-error.js';
import { obtenerContexto } from '../lib/contexto.js';
import { verificarAccessToken } from '../lib/tokens.js';
import { usuarioAutenticado } from '../modulos/auth/auth.service.js';

const BEARER = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/;

/**
 * Exige un access token valido (Authorization: Bearer <jwt>) y deja en req.usuario
 * el id y los roles VIGENTES hoy, leidos de la base en cada peticion: un rol vencido
 * o una cuenta desactivada dejan de valer sin esperar a que el token expire.
 */
export const autenticar: RequestHandler = async (req, _res, next) => {
  const token = BEARER.exec(req.headers.authorization ?? '')?.[1];
  if (!token) throw AppError.noAutenticado();

  const usuarioId = await verificarAccessToken(token);
  req.usuario = await usuarioAutenticado(usuarioId);

  // Para que la auditoria de esta peticion registre quien hizo el cambio.
  const contexto = obtenerContexto();
  if (contexto) contexto.usuarioId = usuarioId;

  next();
};
