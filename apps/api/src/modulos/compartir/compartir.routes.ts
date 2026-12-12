import { Router } from 'express';
import { validar } from '../../middleware/validacion.js';
import { getVistaPreviaEvento } from './compartir.controller.js';
import { idEventoParamsSchema } from './compartir.schema.js';

/**
 * Se monta en /api/compartir. nginx reescribe aqui /eventos/:id cuando lo pide un bot de
 * vista previa (WhatsApp, Telegram, Facebook...): HTML con etiquetas Open Graph, sin sesion.
 */
export const compartirRouter: Router = Router();

compartirRouter.get(
  '/eventos/:id',
  validar({ params: idEventoParamsSchema }),
  getVistaPreviaEvento,
);
