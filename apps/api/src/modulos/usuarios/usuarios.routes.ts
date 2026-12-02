import { Router, type RequestHandler } from 'express';
import { autenticar } from '../../middleware/auth.js';
import { validar } from '../../middleware/validacion.js';
import { getUsuarios } from './usuarios.controller.js';
import { buscarUsuariosQuerySchema, type BuscarUsuariosQuery } from './usuarios.schema.js';

/**
 * GET /api/usuarios?rol=DOCENTE|ESTUDIANTE&q=. La busqueda de estudiantes pasa por
 * `limiteBusqueda` (lo arma crearApp: por usuario y por minuto); la lista de docentes no.
 */
export function crearUsuariosRouter(limiteBusqueda: RequestHandler): Router {
  const router = Router();
  const limitarEstudiantes: RequestHandler = (req, res, next) => {
    if ((req.query as unknown as BuscarUsuariosQuery).rol === 'ESTUDIANTE') {
      limiteBusqueda(req, res, next);
      return;
    }
    next();
  };
  router.get(
    '/',
    autenticar,
    validar({ query: buscarUsuariosQuerySchema }),
    limitarEstudiantes,
    getUsuarios,
  );
  return router;
}
