import express, { Router, type ErrorRequestHandler } from 'express';
import { AppError } from '../../lib/app-error.js';
import { autenticar, autenticarOpcional } from '../../middleware/auth.js';
import { esCreadorDe, exige, param, permite, tieneRol } from '../../middleware/rbac.js';
import { validar } from '../../middleware/validacion.js';
import {
  deleteInscripcion,
  getCalendario,
  getEquipos,
  getEvento,
  getPortada,
  getEventos,
  patchEvento,
  postEvento,
  postInscripcion,
  postPortada,
  postRechazar,
  postVerificar,
} from './eventos.controller.js';
import {
  PORTADA,
  ROLES_VERIFICADORES,
  crearEventoSchema,
  editarEventoSchema,
  idEventoParamsSchema,
  listarEventosQuerySchema,
  portadaParamsSchema,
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
eventosRouter.get('/:id/portada/:archivo', validar({ params: portadaParamsSchema }), getPortada);
// Se abre con un enlace (sin Authorization): sin sesion, solo los eventos VERIFICADOS.
eventosRouter.get('/:id/calendario.ics', autenticarOpcional, validar({ params }), getCalendario);
eventosRouter.get('/:id/equipos', autenticarOpcional, validar({ params }), getEquipos);

eventosRouter.post('/', autenticar, validar({ body: crearEventoSchema }), postEvento);

/** El tope lo corta express.raw; se dice en palabras del usuario. */
const portadaDemasiadoGrande: ErrorRequestHandler = (error: unknown, _req, _res, next) => {
  const grande =
    typeof error === 'object' &&
    error !== null &&
    'type' in error &&
    error.type === 'entity.too.large';
  next(grande ? new AppError(413, 'ARCHIVO_DEMASIADO_GRANDE', 'La portada pasa de 2 MB') : error);
};

// La portada, con la imagen como cuerpo; devuelve la clave para crear o editar el evento.
eventosRouter.post(
  '/portadas',
  autenticar,
  express.raw({ type: [...PORTADA.tipos], limit: PORTADA.maximoBytes }),
  postPortada,
  portadaDemasiadoGrande,
);

// El servicio ademas limita al creador y a quien verifica a eventos PENDIENTES.
eventosRouter.patch(
  '/:id',
  autenticar,
  validar({ params, body: editarEventoSchema }),
  permite(tieneRol(...ROLES_VERIFICADORES), esCreadorDe(param('id'))),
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
