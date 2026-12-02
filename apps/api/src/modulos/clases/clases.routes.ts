import { Router } from 'express';
import { autenticar } from '../../middleware/auth.js';
import { validar } from '../../middleware/validacion.js';
import { getClasesAfectadas } from './clases.controller.js';
import { idSolicitudParamsSchema } from './clases.schema.js';

/** Se monta en /api/solicitudes. Los permisos los decide el servicio (404 antes que 403). */
export const clasesRouter: Router = Router();

clasesRouter.get(
  '/:id/clases-afectadas',
  autenticar,
  validar({ params: idSolicitudParamsSchema }),
  getClasesAfectadas,
);
