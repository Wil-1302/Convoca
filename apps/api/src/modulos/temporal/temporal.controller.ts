// TEMPORAL: ver temporal.schema.ts.
import type { Request, Response } from 'express';
import { responder } from '../../lib/respuesta.js';
import { obtenerResumenSolicitud } from './temporal.service.js';

export async function getSolicitud(req: Request, res: Response): Promise<void> {
  responder(res, await obtenerResumenSolicitud(Number(req.params.id)));
}
