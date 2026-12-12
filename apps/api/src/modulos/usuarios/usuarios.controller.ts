import type { Request, Response } from 'express';
import { AppError } from '../../lib/app-error.js';
import { responder } from '../../lib/respuesta.js';
import type {
  BuscarUsuariosQuery,
  CrearPersonal,
  EditarUsuario,
  ListarUsuariosQuery,
} from './usuarios.schema.js';
import {
  buscarUsuarios,
  crearPersonal,
  editarUsuario,
  listarUsuariosAdmin,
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
