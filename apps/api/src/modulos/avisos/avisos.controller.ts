import type { Request, Response } from 'express';
import { AppError } from '../../lib/app-error.js';
import { responder } from '../../lib/respuesta.js';
import { listarMios, marcarLeido } from './avisos.service.js';

function usuarioId(req: Request): number {
  if (!req.usuario) throw AppError.noAutenticado();
  return req.usuario.id;
}

export async function getAvisos(req: Request, res: Response): Promise<void> {
  responder(res, await listarMios(usuarioId(req)));
}

export async function postLeido(req: Request, res: Response): Promise<void> {
  // params ya validados con zod en la ruta.
  responder(res, await marcarLeido(Number(req.params.id), usuarioId(req)));
}
