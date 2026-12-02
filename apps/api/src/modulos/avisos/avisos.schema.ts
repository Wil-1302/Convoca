import { z } from 'zod';

export type { AvisoApp, ListaAvisos } from '@convoca/compartido';

export const idAvisoParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

/** Un aviso nuevo para varias personas (lo crean otros servicios dentro de su transaccion). */
export interface AvisoNuevo {
  usuarioIds: number[];
  titulo: string;
  cuerpo: string;
  /** Ruta de la web, p. ej. "/tramites/12". */
  enlace: string;
}
