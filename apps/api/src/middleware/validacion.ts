import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { AppError } from '../lib/app-error.js';
import { leerCookies } from '../lib/cookies.js';

export interface EsquemasSolicitud {
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
  /** Se parsean desde la cabecera Cookie y quedan en req.cookies. */
  cookies?: z.ZodType;
}

/**
 * Valida body, query, params y cookies con los esquemas zod definidos en *.schema.ts.
 * Si pasa, reemplaza cada parte por su version parseada (con tipos coercionados y
 * campos desconocidos eliminados). Si falla, lanza AppError 400 VALIDACION.
 */
export function validar(esquemas: EsquemasSolicitud): RequestHandler {
  return (req, _res, next) => {
    const errores: { ubicacion: string; campo: string; mensaje: string }[] = [];
    const partes = ['params', 'query', 'body', 'cookies'] as const;

    for (const parte of partes) {
      const esquema = esquemas[parte];
      if (!esquema) continue;

      const entrada: unknown = parte === 'cookies' ? leerCookies(req.headers.cookie) : req[parte];
      const resultado = esquema.safeParse(entrada);
      if (!resultado.success) {
        for (const issue of resultado.error.issues) {
          errores.push({ ubicacion: parte, campo: issue.path.join('.'), mensaje: issue.message });
        }
        continue;
      }

      // En Express 5 req.query es un getter de solo lectura: se redefine la propiedad.
      Object.defineProperty(req, parte, {
        value: resultado.data,
        writable: true,
        enumerable: true,
        configurable: true,
      });
    }

    if (errores.length > 0) {
      next(new AppError(400, 'VALIDACION', 'Los datos enviados no son validos', errores));
      return;
    }
    next();
  };
}
