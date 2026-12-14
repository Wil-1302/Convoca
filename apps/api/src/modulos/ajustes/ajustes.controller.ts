import type { Request, Response } from 'express';
import { responder } from '../../lib/respuesta.js';
import { obtenerAjustes } from './ajustes.service.js';

/** Publica y cacheable una hora: no cambia sin reiniciar la API. */
export function getAjustes(_req: Request, res: Response): void {
  res.set('Cache-Control', 'public, max-age=3600');
  responder(res, obtenerAjustes());
}
