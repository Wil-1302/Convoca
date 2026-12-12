import type { Request, Response } from 'express';
import { origenDe } from '../eventos/eventos.controller.js';
import { vistaPreviaEvento } from './compartir.service.js';

export async function getVistaPreviaEvento(req: Request, res: Response): Promise<void> {
  const { estado, html } = await vistaPreviaEvento(Number(req.params.id), origenDe(req));
  res.status(estado);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  // Los bots guardan su copia; cinco minutos basta para que un cambio se vea pronto.
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.send(html);
}
