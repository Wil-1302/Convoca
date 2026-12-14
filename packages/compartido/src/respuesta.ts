import type { CodigoError } from './errores.js';

/** Formato de toda respuesta de la API. */
export interface RespuestaExito<T> {
  data: T;
}

export interface RespuestaError {
  error: {
    codigo: CodigoError;
    mensaje: string;
    detalles?: unknown;
  };
}

export type Respuesta<T> = RespuestaExito<T> | RespuestaError;
