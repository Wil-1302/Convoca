import { z } from 'zod';
import type { listarPadronSchema } from '@convoca/compartido';
import { limpiarNombreArchivo } from '../../dominio/archivos.js';

export {
  LIMITES_PADRON,
  estudiantePadronSchema,
  filasPadronSchema,
  listarPadronSchema,
  quitarDelPadronSchema,
  type DatosEstudiantePadron,
  type EstudiantePadron,
  type FilaPadron,
  type FilaRevisada,
  type ListadoPadron,
  type ResultadoImportar,
  type ResultadoQuitar,
} from '@convoca/compartido';

export const idPadronParamsSchema = z.object({ id: z.coerce.number().int().positive() });

/** El archivo va crudo en el cuerpo; su nombre, en la query (para mostrarlo en la vista previa). */
export const leerArchivoQuerySchema = z.object({
  nombre: z
    .string()
    .transform(limpiarNombreArchivo)
    .pipe(z.string().min(1, 'El archivo necesita un nombre').max(150)),
});

export type ListarPadronQuery = z.infer<typeof listarPadronSchema>;
