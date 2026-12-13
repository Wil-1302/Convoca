import { z } from 'zod';

export type { PasoTramite, TipoTramiteCatalogo, TipoTramitePublico } from '@convoca/compartido';

export const codigoTipoParamsSchema = z.object({
  codigo: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9_]{1,39}$/),
});
