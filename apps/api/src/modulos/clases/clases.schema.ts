import { z } from 'zod';
import type { ClasesAfectadas as ClasesAfectadasCompartidas } from '@convoca/compartido';

export const idSolicitudParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type ClasesAfectadas = ClasesAfectadasCompartidas<Date>;
