import { Router } from 'express';
import { autenticar } from '../../middleware/auth.js';
import { validar } from '../../middleware/validacion.js';
import { getYo, postLogin, postLogout, postRefresh } from './auth.controller.js';
import { cookiesRefreshSchema, loginSchema } from './auth.schema.js';

export const authRouter: Router = Router();

authRouter.post('/login', validar({ body: loginSchema }), postLogin);
authRouter.post('/refresh', validar({ cookies: cookiesRefreshSchema }), postRefresh);
authRouter.post('/logout', validar({ cookies: cookiesRefreshSchema }), postLogout);
authRouter.get('/yo', autenticar, getYo);
