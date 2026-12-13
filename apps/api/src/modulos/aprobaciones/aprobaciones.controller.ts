import type { Request, Response } from 'express';
import { AppError } from '../../lib/app-error.js';
import { responder } from '../../lib/respuesta.js';
import type { UsuarioAutenticado } from '../auth/auth.schema.js';
import type { DecisionSolicitud } from './aprobaciones.schema.js';
import { contarPendientes, decidir, enviar, obtenerBandeja } from './aprobaciones.service.js';

/** params ya validados con zod en la ruta. */
const idDe = (req: Request): number => Number(req.params.id);

function usuarioDe(req: Request): UsuarioAutenticado {
  if (!req.usuario) throw AppError.noAutenticado();
  return req.usuario;
}

export async function getBandeja(req: Request, res: Response): Promise<void> {
  responder(res, await obtenerBandeja(usuarioDe(req)));
}

export async function getPendientes(req: Request, res: Response): Promise<void> {
  responder(res, await contarPendientes(usuarioDe(req)));
}

export async function postEnviar(req: Request, res: Response): Promise<void> {
  responder(res, await enviar(idDe(req), usuarioDe(req)));
}

export async function postDecision(req: Request, res: Response): Promise<void> {
  const decision = req.body as DecisionSolicitud;
  responder(res, await decidir(idDe(req), decision, usuarioDe(req)), 201);
}
