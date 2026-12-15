import type { Request, Response } from 'express';
import { AppError } from '../../lib/app-error.js';
import { responder } from '../../lib/respuesta.js';
import type {
  BuscarUsuariosQuery,
  CrearPersonal,
  EditarUsuario,
  ListarUsuariosQuery,
  RestablecerContrasena,
} from './usuarios.schema.js';
import {
  aprobarCuenta,
  buscarUsuarios,
  crearPersonal,
  editarUsuario,
  listarPendientes,
  listarUsuariosAdmin,
  rechazarCuenta,
  restablecerContrasena,
} from './usuarios.service.js';

export async function getUsuarios(req: Request, res: Response): Promise<void> {
  // query ya validada con zod en la ruta.
  responder(res, await buscarUsuarios(req.query as unknown as BuscarUsuariosQuery));
}

export async function getUsuariosAdmin(req: Request, res: Response): Promise<void> {
  responder(res, await listarUsuariosAdmin(req.query as unknown as ListarUsuariosQuery));
}

export async function postUsuario(req: Request, res: Response): Promise<void> {
  responder(res, await crearPersonal(req.body as CrearPersonal), 201);
}

export async function patchUsuario(req: Request, res: Response): Promise<void> {
  if (!req.usuario) throw AppError.noAutenticado();
  responder(
    res,
    await editarUsuario(Number(req.params.id), req.body as EditarUsuario, req.usuario),
  );
}

export async function getPendientes(_req: Request, res: Response): Promise<void> {
  responder(res, await listarPendientes());
}

export async function postAprobar(req: Request, res: Response): Promise<void> {
  responder(res, await aprobarCuenta(Number(req.params.id)));
}

export async function postRechazar(req: Request, res: Response): Promise<void> {
  responder(res, await rechazarCuenta(Number(req.params.id)));
}

export async function postContrasena(req: Request, res: Response): Promise<void> {
  if (!req.usuario) throw AppError.noAutenticado();
  const { password } = req.body as RestablecerContrasena;
  responder(res, await restablecerContrasena(Number(req.params.id), password, req.usuario));
}
