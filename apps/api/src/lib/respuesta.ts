import type { Response } from 'express';

export interface RespuestaExito<T> {
  data: T;
}

export interface RespuestaError {
  error: {
    codigo: string;
    mensaje: string;
    detalles?: unknown;
  };
}

/** Unica forma de responder con exito: siempre { data }. */
export function responder(res: Response, data: unknown, status = 200): void {
  const cuerpo: RespuestaExito<unknown> = { data };
  res.status(status).json(cuerpo);
}
