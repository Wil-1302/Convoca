import { z } from 'zod';

export { periodoSchema, type PeriodoAcademico, type PeriodoNuevo } from '@convoca/compartido';

export const idPeriodoParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});
