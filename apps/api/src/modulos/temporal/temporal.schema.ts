// TEMPORAL: solo para verificar rbac de punta a punta. Se elimina junto con el
// resto del modulo cuando exista el modulo de solicitudes.
import { z } from 'zod';

export const idParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export interface ResumenSolicitud {
  id: number;
  codigo: string;
  estado: string;
  pasoActual: number | null;
}
