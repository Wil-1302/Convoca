import { z } from 'zod';
import type { Bandeja as BandejaCompartida } from '@convoca/compartido';

export { decisionSchema, type DecisionSolicitud } from '@convoca/compartido';

export const idSolicitudParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type Bandeja = BandejaCompartida<Date>;
