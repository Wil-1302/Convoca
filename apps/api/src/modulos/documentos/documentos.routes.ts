import express, { Router, type ErrorRequestHandler } from 'express';
import { AppError } from '../../lib/app-error.js';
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

/** El tope de 10 MB lo corta express.raw; se dice en palabras del usuario. */
const archivoDemasiadoGrande: ErrorRequestHandler = (error: unknown, _req, _res, next) => {
  const demasiadoGrande =
    typeof error === 'object' &&
    error !== null &&
    'type' in error &&
    error.type === 'entity.too.large';
  next(
    demasiadoGrande
      ? new AppError(413, 'ARCHIVO_DEMASIADO_GRANDE', 'El archivo pasa de 10 MB')
      : error,
  );
};

documentosRouter.post(
  '/:id/adjuntos',
  autenticar,
  validar({ params: idSolicitudParamsSchema, query: subirAdjuntoQuerySchema }),
  express.raw({ type: [...TIPOS_ADJUNTO], limit: MAXIMO_ADJUNTO_BYTES }),
  postAdjunto,
  archivoDemasiadoGrande,
);
documentosRouter.get(
  '/:id/adjuntos/:documentoId',
  autenticar,
  validar({ params: documentoParamsSchema }),
  getAdjunto,
);
