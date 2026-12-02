import { Router } from 'express';
import { autenticar } from '../../middleware/auth.js';
import { validar } from '../../middleware/validacion.js';
import { getAvisos, postLeido } from './avisos.controller.js';
import { idAvisoParamsSchema } from './avisos.schema.js';

export const avisosRouter: Router = Router();

avisosRouter.use(autenticar);
avisosRouter.get('/', getAvisos);
avisosRouter.post('/:id/leido', validar({ params: idAvisoParamsSchema }), postLeido);
