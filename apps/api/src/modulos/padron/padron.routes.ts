import express, { Router, type ErrorRequestHandler } from 'express';
import { AppError } from '../../lib/app-error.js';
import { autenticar } from '../../middleware/auth.js';
import { exige } from '../../middleware/rbac.js';
import { validar } from '../../middleware/validacion.js';
import {
  getPadron,
  getPlantilla,
  patchEstudiante,
  postEstudiante,
  postImportar,
  postLeer,
  postQuitar,
  postReincorporar,
  postRevisar,
} from './padron.controller.js';
import {
  LIMITES_PADRON,
  estudiantePadronSchema,
  filasPadronSchema,
  idPadronParamsSchema,
  leerArchivoQuerySchema,
  listarPadronSchema,
  quitarDelPadronSchema,
} from './padron.schema.js';

/**
 * /api/padron. Solo ADMIN lo modifica; DIRECTOR puede verlo.
 *
 * Importar es en tres pasos, para que el admin vea y corrija antes de guardar:
 *   POST /leer?nombre=...   un archivo crudo (PDF de e-UNDAC, .xlsx o .csv) -> sus filas
 *   POST /revisar           todas las filas (de uno o varios archivos) -> clasificadas
 *   POST /importar          las filas confirmadas -> se guardan en una sola transaccion
 * Los archivos solo se leen en memoria: no se guardan en ninguna parte.
 */
export const padronRouter: Router = Router();

const archivoDemasiadoGrande: ErrorRequestHandler = (error: unknown, _req, _res, next) => {
  const grande =
    typeof error === 'object' &&
    error !== null &&
    'type' in error &&
    error.type === 'entity.too.large';
  next(
    grande
      ? new AppError(
          413,
          'ARCHIVO_DEMASIADO_GRANDE',
          `El archivo pasa de ${LIMITES_PADRON.bytes / 1024 / 1024} MB`,
        )
      : error,
  );
};

padronRouter.use(autenticar);

padronRouter.get(
  '/',
  exige('ADMIN', 'DIRECTOR'),
  validar({ query: listarPadronSchema }),
  getPadron,
);
padronRouter.get('/plantilla', exige('ADMIN'), getPlantilla);
padronRouter.post(
  '/leer',
  exige('ADMIN'),
  validar({ query: leerArchivoQuerySchema }),
  express.raw({ type: () => true, limit: LIMITES_PADRON.bytes }),
  postLeer,
  archivoDemasiadoGrande,
);
padronRouter.post('/revisar', exige('ADMIN'), validar({ body: filasPadronSchema }), postRevisar);
padronRouter.post('/importar', exige('ADMIN'), validar({ body: filasPadronSchema }), postImportar);
padronRouter.post('/quitar', exige('ADMIN'), validar({ body: quitarDelPadronSchema }), postQuitar);
padronRouter.post('/', exige('ADMIN'), validar({ body: estudiantePadronSchema }), postEstudiante);
padronRouter.patch(
  '/:id',
  exige('ADMIN'),
  validar({ params: idPadronParamsSchema, body: estudiantePadronSchema }),
  patchEstudiante,
);
padronRouter.post(
  '/:id/reincorporar',
  exige('ADMIN'),
  validar({ params: idPadronParamsSchema }),
  postReincorporar,
);
