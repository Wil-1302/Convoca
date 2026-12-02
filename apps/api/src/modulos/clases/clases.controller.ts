import type { Request, Response } from 'express';
import { AppError } from '../../lib/app-error.js';
import { responder } from '../../lib/respuesta.js';
import { clasesAfectadas } from './clases.service.js';

export async function getClasesAfectadas(req: Request, res: Response): Promise<void> {
  if (!req.usuario) throw AppError.noAutenticado();
  // params ya validados con zod en la ruta.
  responder(res, await clasesAfectadas(Number(req.params.id), req.usuario));
}
