import { z } from 'zod';

/** Tipos de archivo que se aceptan como adjunto y su tope (10 MB). */
export const TIPOS_ADJUNTO = ['application/pdf', 'image/png', 'image/jpeg'] as const;
export const MAXIMO_ADJUNTO_BYTES = 10 * 1024 * 1024;

export const idSolicitudParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const documentoParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
  documentoId: z.coerce.number().int().positive(),
});

/** El archivo va en el cuerpo, crudo; el campo del formulario y el nombre, en la query. */
export const subirAdjuntoQuerySchema = z.object({
  campo: z.string().regex(/^[a-zA-Z][a-zA-Z0-9]*$/, 'Campo no valido'),
  nombre: z.string().trim().min(1).max(255),
});

export type SubirAdjuntoQuery = z.infer<typeof subirAdjuntoQuerySchema>;

export interface ArchivoDescarga {
  contenido: NodeJS.ReadableStream;
  nombre: string;
  tipoMime: string;
  tamanoBytes: number | null;
}
