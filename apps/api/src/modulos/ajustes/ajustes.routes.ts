import { Router } from 'express';
import { getAjustes } from './ajustes.controller.js';

export const ajustesRouter: Router = Router();

ajustesRouter.get('/', getAjustes);
