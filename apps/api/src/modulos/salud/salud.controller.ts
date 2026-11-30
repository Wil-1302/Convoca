import type { Request, Response } from 'express';
import { responder } from '../../lib/respuesta.js';
import { obtenerSalud } from './salud.service.js';

/**
 * Responde { data } tambien cuando algo falla: el chequeo en si se completo.
 * El status 503 permite que nginx / monitoreo detecten el estado degradado.
 */
export async function getSalud(_req: Request, res: Response): Promise<void> {
  const salud = await obtenerSalud();
  responder(res, salud, salud.estado === 'ok' ? 200 : 503);
}
