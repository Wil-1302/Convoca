import express, { Router } from 'express';
import { autenticar } from '../../middleware/auth.js';
import { validar } from '../../middleware/validacion.js';
import { getAdjunto, postAdjunto } from './documentos.controller.js';
import {
  MAXIMO_ADJUNTO_BYTES,
  TIPOS_ADJUNTO,
  documentoParamsSchema,
  idSolicitudParamsSchema,
  subirAdjuntoQuerySchema,
} from './documentos.schema.js';

/**
 * Se monta en /api/solicitudes. Subir: POST /:id/adjuntos?campo=...&nombre=... con el
 * archivo como cuerpo (Content-Type del archivo). Los permisos los decide el servicio.
 */
export const documentosRouter: Router = Router();

documentosRouter.post(
  '/:id/adjuntos',
  autenticar,
  validar({ params: idSolicitudParamsSchema, query: subirAdjuntoQuerySchema }),
  express.raw({ type: [...TIPOS_ADJUNTO], limit: MAXIMO_ADJUNTO_BYTES }),
  postAdjunto,
);
documentosRouter.get(
  '/:id/adjuntos/:documentoId',
  autenticar,
  validar({ params: documentoParamsSchema }),
  getAdjunto,
);
