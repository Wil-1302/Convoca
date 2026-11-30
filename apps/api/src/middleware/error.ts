import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../lib/app-error.js';
import type { RespuestaError } from '../lib/respuesta.js';
import { env } from '../config/env.js';

/** Ruta no registrada: se convierte en AppError para mantener un solo formato. */
export const noEncontrado: RequestHandler = (req, _res, next) => {
  next(AppError.noEncontrado(`No existe la ruta ${req.method} ${req.path}`));
};

function esErrorDeBodyParser(error: unknown): error is { type: string; status: number } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'type' in error &&
    typeof error.type === 'string' &&
    'status' in error &&
    typeof error.status === 'number'
  );
}

function traducir(error: unknown): { status: number; cuerpo: RespuestaError } {
  if (error instanceof AppError) {
    const cuerpo: RespuestaError = { error: { codigo: error.codigo, mensaje: error.message } };
    if (error.detalles !== undefined) cuerpo.error.detalles = error.detalles;
    return { status: error.status, cuerpo };
  }

  // Un servicio que parsea con zod fuera del middleware de validacion.
  if (error instanceof ZodError) {
    return {
      status: 400,
      cuerpo: {
        error: {
          codigo: 'VALIDACION',
          mensaje: 'Los datos enviados no son validos',
          detalles: error.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message })),
        },
      },
    };
  }

  if (esErrorDeBodyParser(error)) {
    if (error.type === 'entity.parse.failed') {
      return {
        status: 400,
        cuerpo: { error: { codigo: 'JSON_INVALIDO', mensaje: 'El cuerpo no es JSON valido' } },
      };
    }
    if (error.type === 'entity.too.large') {
      return {
        status: 413,
        cuerpo: {
          error: { codigo: 'CUERPO_DEMASIADO_GRANDE', mensaje: 'El cuerpo excede el limite' },
        },
      };
    }
  }

  return {
    status: 500,
    cuerpo: { error: { codigo: 'ERROR_INTERNO', mensaje: 'Ocurrio un error inesperado' } },
  };
}

/** Unico punto donde un error se convierte en respuesta HTTP. Debe montarse al final. */
export const manejarErrores: ErrorRequestHandler = (error: unknown, req, res, _next) => {
  const { status, cuerpo } = traducir(error);
  if (status >= 500 && env.NODE_ENV !== 'test') {
    console.error(`[error] ${req.method} ${req.originalUrl}`, error);
  }
  res.status(status).json(cuerpo);
};
