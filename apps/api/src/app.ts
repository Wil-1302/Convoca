import express, { type Express } from 'express';
import { manejarErrores, noEncontrado } from './middleware/error.js';
import { saludRouter } from './modulos/salud/salud.routes.js';

export function crearApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback'); // detras de nginx
  app.use(express.json({ limit: '1mb' }));

  // Modulos
  app.use('/api/salud', saludRouter);

  // Siempre al final: 404 y traduccion de errores
  app.use(noEncontrado);
  app.use(manejarErrores);

  return app;
}
