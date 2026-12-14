import type { Request, RequestHandler } from 'express';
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
  await cargarUsuario(req, token);
  exigirContrasenaPropia(req);
  next();
};

/**
 * Como `autenticar`, pero deja pasar a quien todavia tiene la contrasena que le asigno el
 * admin. Solo para ver su perfil y cambiarla (`/api/auth/yo` y `/api/auth/contrasena`).
 */
export const autenticarAunqueDebaCambiar: RequestHandler = async (req, _res, next) => {
  const token = BEARER.exec(req.headers.authorization ?? '')?.[1];
  if (!token) throw AppError.noAutenticado();
  await cargarUsuario(req, token);
  next();
};

/** Con la contrasena asignada no se hace nada mas: primero se cambia. */
function exigirContrasenaPropia(req: Request): void {
  if (req.usuario?.debeCambiarContrasena) {
    throw new AppError(
      403,
      'DEBE_CAMBIAR_CONTRASENA',
      'Cambia la contrasena que te asignaron antes de seguir',
    );
  }
}

/**
 * Para rutas publicas que muestran mas con sesion: sin Authorization sigue como
 * anonimo, pero un token presente e invalido o vencido igual responde 401 (el cliente
 * debe renovarlo, no recibir en silencio la vista anonima).
 */
export const autenticarOpcional: RequestHandler = async (req, _res, next) => {
  if (req.headers.authorization === undefined) {
    next();
    return;
  }
  const token = BEARER.exec(req.headers.authorization)?.[1];
  if (!token) throw AppError.noAutenticado('Token invalido');
  await cargarUsuario(req, token);
  exigirContrasenaPropia(req);
  next();
};

async function cargarUsuario(req: Request, token: string): Promise<void> {
  const usuarioId = await verificarAccessToken(token);
  req.usuario = await usuarioAutenticado(usuarioId);

  // Para que la auditoria de esta peticion registre quien hizo el cambio.
  const contexto = obtenerContexto();
  if (contexto) contexto.usuarioId = usuarioId;
}
