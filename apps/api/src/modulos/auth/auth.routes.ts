import { Router } from 'express';
import { autenticarAunqueDebaCambiar } from '../../middleware/auth.js';
import { validar } from '../../middleware/validacion.js';
import { getYo, postLogin, postLogout, postMiContrasena, postRefresh } from './auth.controller.js';
import { cambiarMiContrasenaSchema, cookiesRefreshSchema, loginSchema } from './auth.schema.js';

export const authRouter: Router = Router();

authRouter.post('/login', validar({ body: loginSchema }), postLogin);
authRouter.post('/refresh', validar({ cookies: cookiesRefreshSchema }), postRefresh);
authRouter.post('/logout', validar({ cookies: cookiesRefreshSchema }), postLogout);
// Las dos unicas rutas que sirven a quien todavia tiene la contrasena asignada.
authRouter.get('/yo', autenticarAunqueDebaCambiar, getYo);
authRouter.post(
  '/contrasena',
  autenticarAunqueDebaCambiar,
  validar({ body: cambiarMiContrasenaSchema }),
  postMiContrasena,
);
