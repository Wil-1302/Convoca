import type { Request, Response } from 'express';
import { responder } from '../../lib/respuesta.js';
import { listarTiposTramite, obtenerTipoTramite } from './tipos-tramite.service.js';

export async function getTiposTramite(_req: Request, res: Response): Promise<void> {
  responder(res, await listarTiposTramite());
}

export async function getTipoTramite(req: Request, res: Response): Promise<void> {
  // params ya validados y en mayusculas (codigoTipoParamsSchema).
  responder(res, await obtenerTipoTramite(String(req.params.codigo)));
}
