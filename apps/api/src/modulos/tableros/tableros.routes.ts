import { Router } from 'express';
import { autenticar } from '../../middleware/auth.js';
import { exige } from '../../middleware/rbac.js';
import { getComunidad, getDireccion, getEstudiante, getFirmante } from './tableros.controller.js';
import { ROLES_TABLERO } from './tableros.schema.js';

/**
 * Tableros del Inicio. Cada rol pide el suyo (ver tableroDe en compartido); el de quien
 * firma tambien lo pueden pedir direccion y decanato, que firman pasos. El de comunidad
 * es de todos.
 */
export const tablerosRouter: Router = Router();

tablerosRouter.use(autenticar);
tablerosRouter.get('/estudiante', exige(...ROLES_TABLERO.estudiante), getEstudiante);
tablerosRouter.get(
  '/firmante',
  exige(...ROLES_TABLERO.firmante, 'DIRECTOR', 'DECANO'),
  getFirmante,
);
tablerosRouter.get('/direccion', exige(...ROLES_TABLERO.direccion), getDireccion);
tablerosRouter.get('/comunidad', getComunidad);
