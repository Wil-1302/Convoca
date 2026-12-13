import type { Request, Response } from 'express';
import { responder } from '../../lib/respuesta.js';
import type { PeriodoNuevo } from './periodos.schema.js';
import { borrarPeriodo, crearPeriodo, editarPeriodo, listarPeriodos } from './periodos.service.js';

/** params ya validados con zod en la ruta. */
const idDe = (req: Request): number => Number(req.params.id);

export async function getPeriodos(_req: Request, res: Response): Promise<void> {
  responder(res, await listarPeriodos());
}

export async function postPeriodo(req: Request, res: Response): Promise<void> {
  responder(res, await crearPeriodo(req.body as PeriodoNuevo), 201);
}

export async function putPeriodo(req: Request, res: Response): Promise<void> {
  responder(res, await editarPeriodo(idDe(req), req.body as PeriodoNuevo));
}

export async function deletePeriodo(req: Request, res: Response): Promise<void> {
  await borrarPeriodo(idDe(req));
  responder(res, await listarPeriodos());
}
