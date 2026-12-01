import { Router } from 'express';
import { autenticar, autenticarOpcional } from '../../middleware/auth.js';
import { esCreadorDe, exige, param, permite, tieneRol } from '../../middleware/rbac.js';
import { validar } from '../../middleware/validacion.js';
import {
  deleteInscripcion,
  getEquipos,
  getEvento,
  getEventos,
  patchEvento,
  postEvento,
  postInscripcion,
  postRechazar,
  postVerificar,
} from './eventos.controller.js';
import {
  ROLES_VERIFICADORES,
  crearEventoSchema,
  editarEventoSchema,
  idEventoParamsSchema,
  listarEventosQuerySchema,
  rechazarEventoSchema,
} from './eventos.schema.js';

export const eventosRouter: Router = Router();
const params = idEventoParamsSchema;

// Lectura publica; con sesion se ven ademas los eventos propios (y todos, si verifica).
eventosRouter.get(
  '/',
  autenticarOpcional,
  validar({ query: listarEventosQuerySchema }),
  getEventos,
);
eventosRouter.get('/:id', autenticarOpcional, validar({ params }), getEvento);
eventosRouter.get('/:id/equipos', autenticarOpcional, validar({ params }), getEquipos);

eventosRouter.post('/', autenticar, validar({ body: crearEventoSchema }), postEvento);

// El servicio ademas limita al creador a eventos PENDIENTES.
eventosRouter.patch(
  '/:id',
  autenticar,
  validar({ params, body: editarEventoSchema }),
  permite(tieneRol('DIRECTOR'), esCreadorDe(param('id'))),
  patchEvento,
);

eventosRouter.post(
  '/:id/verificar',
  autenticar,
  exige(...ROLES_VERIFICADORES),
  validar({ params }),
  postVerificar,
);
eventosRouter.post(
  '/:id/rechazar',
  autenticar,
  exige(...ROLES_VERIFICADORES),
  validar({ params, body: rechazarEventoSchema }),
  postRechazar,
);

eventosRouter.post('/:id/inscribirse', autenticar, validar({ params }), postInscripcion);
eventosRouter.delete('/:id/inscribirse', autenticar, validar({ params }), deleteInscripcion);
