import { Router } from 'express';
import { autenticar } from '../../middleware/auth.js';
import { validar } from '../../middleware/validacion.js';
import { getTipoTramite, getTiposTramite } from './tipos-tramite.controller.js';
import { codigoTipoParamsSchema } from './tipos-tramite.schema.js';

export const tiposTramiteRouter: Router = Router();

// Catalogo de tramites activos, con su formulario y su cadena de aprobacion.
tiposTramiteRouter.get('/', autenticar, getTiposTramite);
tiposTramiteRouter.get(
  '/:codigo',
  autenticar,
  validar({ params: codigoTipoParamsSchema }),
  getTipoTramite,
);
