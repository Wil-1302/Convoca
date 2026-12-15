import type { Request, Response } from 'express';
import { fijarRefresh } from '../../lib/cookies.js';
import { responder } from '../../lib/respuesta.js';
import { DURACION_ACCESS_S } from '../../lib/tokens.js';
import type {
  CambiarContrasena,
  CompletarRegistro,
  PedirCodigo,
  SolicitarCuenta,
  VerificarCodigo,
} from './cuentas.schema.js';
import {
  cambiarContrasena,
  completarRegistro,
  pedirCodigoRecuperacion,
  pedirCodigoRegistro,
  solicitarCuenta,
  verificarCodigoRegistro,
  verificarSinCorreo,
} from './cuentas.service.js';

// Cuerpos ya validados con zod en la ruta.

export async function postCodigoRegistro(req: Request, res: Response): Promise<void> {
  responder(res, await pedirCodigoRegistro((req.body as PedirCodigo).correo));
}

export async function postVerificarRegistro(req: Request, res: Response): Promise<void> {
  responder(res, await verificarCodigoRegistro(req.body as VerificarCodigo));
}

export async function postRegistro(req: Request, res: Response): Promise<void> {
  const { accessToken, refreshToken, usuario } = await completarRegistro(
    req.body as CompletarRegistro,
  );
  fijarRefresh(res, refreshToken);
  responder(
    res,
    { accessToken, tipo: 'Bearer', expiraEnSegundos: DURACION_ACCESS_S, usuario },
    201,
  );
}

export async function postVerificarSinCorreo(req: Request, res: Response): Promise<void> {
  responder(res, await verificarSinCorreo((req.body as PedirCodigo).correo));
}

export async function postSolicitud(req: Request, res: Response): Promise<void> {
  responder(res, await solicitarCuenta(req.body as SolicitarCuenta), 201);
}

export async function postCodigoRecuperacion(req: Request, res: Response): Promise<void> {
  responder(res, await pedirCodigoRecuperacion((req.body as PedirCodigo).correo));
}

export async function postRecuperacion(req: Request, res: Response): Promise<void> {
  await cambiarContrasena(req.body as CambiarContrasena);
  responder(res, { contrasenaCambiada: true });
}
