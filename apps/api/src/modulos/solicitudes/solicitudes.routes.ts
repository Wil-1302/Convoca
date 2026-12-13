import { Router, type RequestHandler } from 'express';
import { ROLES_BUSCAN_ESTUDIANTES } from '@convoca/compartido';
import { autenticar } from '../../middleware/auth.js';
import { exige } from '../../middleware/rbac.js';
import { validar } from '../../middleware/validacion.js';
import {
  deleteParticipante,
  deleteSolicitud,
  getEstudiantes,
  getMias,
  getSolicitud,
  patchSolicitud,
  postParticipante,
  postSolicitud,
} from './solicitudes.controller.js';
import {
  agregarParticipanteSchema,
  buscarEstudiantesQuerySchema,
  crearSolicitudSchema,
  editarSolicitudSchema,
  idSolicitudParamsSchema,
  listarMisSolicitudesQuerySchema,
  participanteParamsSchema,
} from './solicitudes.schema.js';

/**
 * Los permisos sobre una solicitud concreta (verla, editarla, sus participantes) los
 * decide el servicio, porque quien no puede verla debe recibir 404 y no 403. La busqueda de
 * estudiantes (padron y cuentas) es solo para quienes arman tramites grupales
 * (ROLES_BUSCAN_ESTUDIANTES) y pasa por `limiteBusqueda` (por usuario y por minuto).
 */
export function crearSolicitudesRouter(limiteBusqueda: RequestHandler): Router {
  const router = Router();
  const params = idSolicitudParamsSchema;

  router.use(autenticar);

  router.post('/', validar({ body: crearSolicitudSchema }), postSolicitud);
  // Antes de /:id, para que "mias" y "estudiantes" no se tomen como un id.
  router.get('/mias', validar({ query: listarMisSolicitudesQuerySchema }), getMias);
  router.get(
    '/estudiantes',
    exige(...ROLES_BUSCAN_ESTUDIANTES),
    validar({ query: buscarEstudiantesQuerySchema }),
    limiteBusqueda,
    getEstudiantes,
  );
  router.get('/:id', validar({ params }), getSolicitud);
  router.patch('/:id', validar({ params, body: editarSolicitudSchema }), patchSolicitud);
  router.delete('/:id', validar({ params }), deleteSolicitud);

  router.post(
    '/:id/participantes',
    validar({ params, body: agregarParticipanteSchema }),
    postParticipante,
  );
  router.delete(
    '/:id/participantes/:participanteId',
    validar({ params: participanteParamsSchema }),
    deleteParticipante,
  );
  return router;
}
