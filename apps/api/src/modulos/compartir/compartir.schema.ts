import { z } from 'zod';

export const idEventoParamsSchema = z.object({ id: z.coerce.number().int().positive() });

/**
 * Imagen generica (1200x630, la sirve la web desde public/) para los eventos sin portada:
 * los bots de vista previa no dibujan SVG, asi que la portada generada no les sirve.
 */
export const IMAGEN_GENERICA = { ruta: '/og-convoca.png', ancho: 1200, alto: 630 } as const;
