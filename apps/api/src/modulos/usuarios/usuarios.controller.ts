import type { Request, Response } from 'express';
import { responder } from '../../lib/respuesta.js';
import type { BuscarUsuariosQuery } from './usuarios.schema.js';
import { buscarUsuarios } from './usuarios.service.js';

export async function getUsuarios(req: Request, res: Response): Promise<void> {
  // query ya validada con zod en la ruta.
  responder(res, await buscarUsuarios(req.query as unknown as BuscarUsuariosQuery));
}
