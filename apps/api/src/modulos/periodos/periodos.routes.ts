import { ROLES_PERIODOS } from '@convoca/compartido';
import { Router } from 'express';
import { autenticar } from '../../middleware/auth.js';
import { exige } from '../../middleware/rbac.js';
import { validar } from '../../middleware/validacion.js';
import { deletePeriodo, getPeriodos, postPeriodo, putPeriodo } from './periodos.controller.js';
import { idPeriodoParamsSchema, periodoSchema } from './periodos.schema.js';

/**
 * /api/periodos: los periodos academicos. Los carga ADMIN o DIRECTOR; los tableros los
 * leen directo del servicio.
 */
export const periodosRouter: Router = Router();
const params = idPeriodoParamsSchema;

periodosRouter.use(autenticar, exige(...ROLES_PERIODOS));
periodosRouter.get('/', getPeriodos);
periodosRouter.post('/', validar({ body: periodoSchema }), postPeriodo);
periodosRouter.put('/:id', validar({ params, body: periodoSchema }), putPeriodo);
periodosRouter.delete('/:id', validar({ params }), deletePeriodo);
