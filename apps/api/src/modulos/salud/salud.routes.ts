import { Router } from 'express';
import { getSalud } from './salud.controller.js';

export const saludRouter: Router = Router();

saludRouter.get('/', getSalud);
