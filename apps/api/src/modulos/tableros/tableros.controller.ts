import type { Request, Response } from 'express';
import { AppError } from '../../lib/app-error.js';
import { responder } from '../../lib/respuesta.js';
import type { UsuarioAutenticado } from '../auth/auth.schema.js';
import {
  tableroComunidad,
  tableroDireccion,
  tableroEstudiante,
  tableroFirmante,
} from './tableros.service.js';

function usuarioDe(req: Request): UsuarioAutenticado {
  if (!req.usuario) throw AppError.noAutenticado();
  return req.usuario;
}

export async function getEstudiante(req: Request, res: Response): Promise<void> {
  responder(res, await tableroEstudiante(usuarioDe(req)));
}

export async function getFirmante(req: Request, res: Response): Promise<void> {
  responder(res, await tableroFirmante(usuarioDe(req)));
}

export async function getDireccion(req: Request, res: Response): Promise<void> {
  responder(res, await tableroDireccion(usuarioDe(req)));
}

export async function getComunidad(req: Request, res: Response): Promise<void> {
  responder(res, await tableroComunidad(usuarioDe(req)));
}
