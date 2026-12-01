import type { RespuestaExito } from '@convoca/compartido';
import type { Response } from 'express';

export type { RespuestaError, RespuestaExito } from '@convoca/compartido';

/** Unica forma de responder con exito: siempre { data }. */
export function responder(res: Response, data: unknown, status = 200): void {
  const cuerpo: RespuestaExito<unknown> = { data };
  res.status(status).json(cuerpo);
}
