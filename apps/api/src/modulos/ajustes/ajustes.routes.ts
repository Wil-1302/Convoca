import { Router } from 'express';
import { autenticar } from '../../middleware/auth.js';
import { exige } from '../../middleware/rbac.js';
import { validar } from '../../middleware/validacion.js';
import {
  getAjustes,
  getCorreo,
  postPruebaCorreo,
  putAgregador,
  putCorreo,
} from './ajustes.controller.js';
import {
  configurarCorreoSchema,
  contactoAgregadorSchema,
  probarCorreoSchema,
} from './ajustes.schema.js';

/**
 *   GET  /api/ajustes                 publica: demo y si hay correo
 *   GET  /api/ajustes/correo          ADMIN: el correo (sin la contrasena) y el contacto
 *   PUT  /api/ajustes/correo          ADMIN: guarda el servidor de correo
 *   POST /api/ajustes/correo/prueba   ADMIN: envia el correo de prueba; si llega, queda activo
 *   PUT  /api/ajustes/agregador       ADMIN: el contacto del agregador
 */
export const ajustesRouter: Router = Router();

ajustesRouter.get('/', getAjustes);
ajustesRouter.get('/correo', autenticar, exige('ADMIN'), getCorreo);
ajustesRouter.put(
  '/correo',
  autenticar,
  exige('ADMIN'),
  validar({ body: configurarCorreoSchema }),
  putCorreo,
);
ajustesRouter.post(
  '/correo/prueba',
  autenticar,
  exige('ADMIN'),
  validar({ body: probarCorreoSchema }),
  postPruebaCorreo,
);
ajustesRouter.put(
  '/agregador',
  autenticar,
  exige('ADMIN'),
  validar({ body: contactoAgregadorSchema }),
  putAgregador,
);
