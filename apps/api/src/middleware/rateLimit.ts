import type { Request, RequestHandler } from 'express';
import { AppError } from '../lib/app-error.js';

export interface OpcionesLimite {
  /** Peticiones permitidas a cada clave (por defecto, cada IP) en cada ventana. */
  max: number;
  ventanaMs: number;
  /** De quien se cuentan las peticiones. Por defecto la IP. */
  clave?: (req: Request) => string;
}

/**
 * Limite por IP (o por la clave que se indique) con ventana fija, en memoria del proceso.
 * Alcanza mientras la API corra en un solo proceso detras de nginx; con varias instancias
 * habria que mover los contadores a Redis.
 * req.ip es la IP real del cliente gracias a 'trust proxy' (PROXIES_DE_CONFIANZA en app.ts).
 *
 * Responde 429 DEMASIADAS_PETICIONES y publica las cabeceras RateLimit-* y Retry-After.
 */
export function limitarPeticiones({
  max,
  ventanaMs,
  clave = (req) => req.ip ?? 'desconocida',
}: OpcionesLimite): RequestHandler {
  const contadores = new Map<string, { cuenta: number; reinicio: number }>();

  // Limpieza periodica para que IPs que ya no vuelven no se acumulen.
  const limpieza = setInterval(() => {
    const ahora = Date.now();
    for (const [quien, contador] of contadores) {
      if (contador.reinicio <= ahora) contadores.delete(quien);
    }
  }, ventanaMs);
  limpieza.unref();

  return (req, res, next) => {
    const ahora = Date.now();
    const quien = clave(req);
    let contador = contadores.get(quien);
    if (!contador || contador.reinicio <= ahora) {
      contador = { cuenta: 0, reinicio: ahora + ventanaMs };
      contadores.set(quien, contador);
    }
    contador.cuenta += 1;

    const segundosParaReinicio = Math.ceil((contador.reinicio - ahora) / 1000);
    res.setHeader('RateLimit-Limit', max);
    res.setHeader('RateLimit-Remaining', Math.max(0, max - contador.cuenta));
    res.setHeader('RateLimit-Reset', segundosParaReinicio);

    if (contador.cuenta > max) {
      res.setHeader('Retry-After', segundosParaReinicio);
      throw new AppError(
        429,
        'DEMASIADAS_PETICIONES',
        'Demasiadas peticiones: intenta de nuevo en unos segundos',
      );
    }
    next();
  };
}
