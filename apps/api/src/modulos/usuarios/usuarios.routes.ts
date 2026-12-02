import { Router } from 'express';
import { autenticar } from '../../middleware/auth.js';
import { validar } from '../../middleware/validacion.js';
import { getUsuarios } from './usuarios.controller.js';
import { buscarUsuariosQuerySchema } from './usuarios.schema.js';

export const usuariosRouter: Router = Router();

usuariosRouter.get('/', autenticar, validar({ query: buscarUsuariosQuerySchema }), getUsuarios);
