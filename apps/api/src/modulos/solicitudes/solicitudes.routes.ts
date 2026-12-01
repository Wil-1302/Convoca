import { Router } from 'express';
import { autenticar } from '../../middleware/auth.js';
import { validar } from '../../middleware/validacion.js';
import {
  deleteParticipante,
  deleteSolicitud,
  getMias,
  getSolicitud,
  patchSolicitud,
  postParticipante,
  postSolicitud,
} from './solicitudes.controller.js';
import {
  agregarParticipanteSchema,
  crearSolicitudSchema,
  editarSolicitudSchema,
  idSolicitudParamsSchema,
  listarMisSolicitudesQuerySchema,
  participanteParamsSchema,
} from './solicitudes.schema.js';

/**
 * Los permisos sobre una solicitud concreta (verla, editarla, sus participantes) los
 * decide el servicio, porque quien no puede verla debe recibir 404 y no 403.
 */
export const solicitudesRouter: Router = Router();
const params = idSolicitudParamsSchema;

solicitudesRouter.use(autenticar);

solicitudesRouter.post('/', validar({ body: crearSolicitudSchema }), postSolicitud);
// Antes de /:id, para que "mias" no se tome como un id.
solicitudesRouter.get('/mias', validar({ query: listarMisSolicitudesQuerySchema }), getMias);
solicitudesRouter.get('/:id', validar({ params }), getSolicitud);
solicitudesRouter.patch('/:id', validar({ params, body: editarSolicitudSchema }), patchSolicitud);
solicitudesRouter.delete('/:id', validar({ params }), deleteSolicitud);

solicitudesRouter.post(
  '/:id/participantes',
  validar({ params, body: agregarParticipanteSchema }),
  postParticipante,
);
solicitudesRouter.delete(
  '/:id/participantes/:usuarioId',
  validar({ params: participanteParamsSchema }),
  deleteParticipante,
);
