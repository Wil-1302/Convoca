import type { Request, Response } from 'express';
import { responder } from '../../lib/respuesta.js';
import type { ConfigurarCorreo, ContactoAgregador, ProbarCorreo } from './ajustes.schema.js';
import {
  configurarContactoAgregador,
  configurarCorreo,
  obtenerAjustes,
  obtenerConfiguracionCorreo,
  probarCorreo,
} from './ajustes.service.js';

/** Publica. Cambia cuando un ADMIN configura el correo: que no quede en ninguna cache. */
export async function getAjustes(_req: Request, res: Response): Promise<void> {
  res.set('Cache-Control', 'no-cache');
  responder(res, await obtenerAjustes());
}

export async function getCorreo(_req: Request, res: Response): Promise<void> {
  res.set('Cache-Control', 'no-store');
  responder(res, await obtenerConfiguracionCorreo());
}

export async function putCorreo(req: Request, res: Response): Promise<void> {
  responder(res, await configurarCorreo(req.body as ConfigurarCorreo));
}

export async function postPruebaCorreo(req: Request, res: Response): Promise<void> {
  responder(res, await probarCorreo(req.body as ProbarCorreo));
}

export async function putAgregador(req: Request, res: Response): Promise<void> {
  responder(res, await configurarContactoAgregador(req.body as ContactoAgregador));
}
