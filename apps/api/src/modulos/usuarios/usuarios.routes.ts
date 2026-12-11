import { Router, type RequestHandler } from 'express';
import { autenticar } from '../../middleware/auth.js';
import { exige } from '../../middleware/rbac.js';
import { validar } from '../../middleware/validacion.js';
import { getUsuarios, getUsuariosAdmin, patchUsuario, postUsuario } from './usuarios.controller.js';
import {
  buscarUsuariosQuerySchema,
  crearPersonalSchema,
  editarUsuarioSchema,
  idUsuarioParamsSchema,
  listarUsuariosSchema,
  type BuscarUsuariosQuery,
} from './usuarios.schema.js';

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
  // Administracion de cuentas (ADMIN): GET /admin, POST / y PATCH /:id.
  router.get(
    '/admin',
    autenticar,
    exige('ADMIN'),
    validar({ query: listarUsuariosSchema }),
    getUsuariosAdmin,
  );
  router.post('/', autenticar, exige('ADMIN'), validar({ body: crearPersonalSchema }), postUsuario);
  router.patch(
    '/:id',
    autenticar,
    exige('ADMIN'),
    validar({ params: idUsuarioParamsSchema, body: editarUsuarioSchema }),
    patchUsuario,
  );
  return router;
}
