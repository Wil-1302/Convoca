import type { RequestHandler } from 'express';
import { AppError } from '../lib/app-error.js';

export interface OpcionesLimite {
  /** Peticiones permitidas por IP en cada ventana. */
  max: number;
  ventanaMs: number;
}

/**
 * Limite por IP con ventana fija, en memoria del proceso. Alcanza mientras la API
 * corra en un solo proceso detras de nginx; con varias instancias habria que mover
 * los contadores a Redis. req.ip es la IP real del cliente gracias a 'trust proxy'.
 *
 * Responde 429 DEMASIADAS_PETICIONES y publica las cabeceras RateLimit-* y Retry-After.
 */
export function limitarPeticiones({ max, ventanaMs }: OpcionesLimite): RequestHandler {
  const contadores = new Map<string, { cuenta: number; reinicio: number }>();

  // Limpieza periodica para que IPs que ya no vuelven no se acumulen.
  const limpieza = setInterval(() => {
    const ahora = Date.now();
    for (const [ip, contador] of contadores) {
      if (contador.reinicio <= ahora) contadores.delete(ip);
    }
  }, ventanaMs);
  limpieza.unref();

  return (req, res, next) => {
    const ahora = Date.now();
    const ip = req.ip ?? 'desconocida';
    let contador = contadores.get(ip);
    if (!contador || contador.reinicio <= ahora) {
      contador = { cuenta: 0, reinicio: ahora + ventanaMs };
      contadores.set(ip, contador);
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
