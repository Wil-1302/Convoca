import { Router } from 'express';
import { autenticar } from '../../middleware/auth.js';
import { validar } from '../../middleware/validacion.js';
import { getBandeja, getPendientes, postDecision, postEnviar } from './aprobaciones.controller.js';
import { decisionSchema, idSolicitudParamsSchema } from './aprobaciones.schema.js';

/**
 * La cadena de aprobacion. Se monta en /api. Los permisos sobre una solicitud concreta los
 * decide el servicio (404 si no la ve, 403 si no le toca, 409 si el estado no lo permite).
 */
export const aprobacionesRouter: Router = Router();
const params = idSolicitudParamsSchema;

aprobacionesRouter.get('/bandeja', autenticar, getBandeja);
// El contador de la navegacion: cuantas solicitudes (y eventos) esperan mi firma.
aprobacionesRouter.get('/bandeja/pendientes', autenticar, getPendientes);
aprobacionesRouter.post('/solicitudes/:id/enviar', autenticar, validar({ params }), postEnviar);
aprobacionesRouter.post(
  '/solicitudes/:id/decisiones',
  autenticar,
  validar({ params, body: decisionSchema }),
  postDecision,
);
