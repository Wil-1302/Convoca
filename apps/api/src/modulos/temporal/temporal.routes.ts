// TEMPORAL: ver temporal.schema.ts.
import { Router } from 'express';
import { autenticar } from '../../middleware/auth.js';
import { esAprobadorDe, esDuenoDe, param, permite } from '../../middleware/rbac.js';
import { validar } from '../../middleware/validacion.js';
import { getSolicitud } from './temporal.controller.js';
import { idParamsSchema } from './temporal.schema.js';

export const temporalRouter: Router = Router();

// Ve la solicitud su solicitante o quien debe firmar su paso actual.
temporalRouter.get(
  '/solicitudes/:id',
  autenticar,
  validar({ params: idParamsSchema }),
  permite(esDuenoDe(param('id')), esAprobadorDe(param('id'))),
  getSolicitud,
);
