import { Router } from 'express';
import { validar } from '../../middleware/validacion.js';
import {
  postCodigoRecuperacion,
  postCodigoRegistro,
  postRecuperacion,
  postRegistro,
  postVerificarRegistro,
} from './cuentas.controller.js';
import {
  cambiarContrasenaSchema,
  completarRegistroSchema,
  pedirCodigoSchema,
  verificarCodigoSchema,
} from './cuentas.schema.js';

/**
 * Se monta en /api/auth (comparte su limite por IP). Sin sesion:
 *   POST /registro/codigo       correo del padron -> se le envia un codigo
 *   POST /registro/verificar    correo + codigo -> el nombre que viene del padron
 *   POST /registro              correo + codigo + contrasena + perfil -> cuenta y sesion
 *   POST /recuperacion/codigo   correo -> codigo, si tiene cuenta activa
 *   POST /recuperacion          correo + codigo + contrasena nueva
 * Los demas roles no se registran solos: los crea el admin (/api/usuarios).
 */
export const cuentasRouter: Router = Router();

cuentasRouter.post('/registro/codigo', validar({ body: pedirCodigoSchema }), postCodigoRegistro);
cuentasRouter.post(
  '/registro/verificar',
  validar({ body: verificarCodigoSchema }),
  postVerificarRegistro,
);
cuentasRouter.post('/registro', validar({ body: completarRegistroSchema }), postRegistro);
cuentasRouter.post(
  '/recuperacion/codigo',
  validar({ body: pedirCodigoSchema }),
  postCodigoRecuperacion,
);
cuentasRouter.post('/recuperacion', validar({ body: cambiarContrasenaSchema }), postRecuperacion);
