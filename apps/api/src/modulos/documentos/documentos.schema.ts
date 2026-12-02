import { z } from 'zod';
import { limpiarNombreArchivo } from '../../dominio/archivos.js';

export { MAXIMO_ADJUNTO_BYTES, TIPOS_ADJUNTO } from '../../dominio/archivos.js';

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
  nombre: z
    .string()
    .transform(limpiarNombreArchivo)
    .pipe(z.string().min(1, 'El archivo necesita un nombre').max(255)),
});

export type SubirAdjuntoQuery = z.infer<typeof subirAdjuntoQuerySchema>;

export interface ArchivoDescarga {
  contenido: NodeJS.ReadableStream;
  nombre: string;
  tipoMime: string;
  tamanoBytes: number | null;
}
