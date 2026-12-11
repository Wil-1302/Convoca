import type { Request, Response } from 'express';
import { AppError } from '../../lib/app-error.js';
import { responder } from '../../lib/respuesta.js';
import type { DatosEstudiantePadron, FilaPadron, ListarPadronQuery } from './padron.schema.js';
import {
  agregarEstudiante,
  editarEstudiante,
  importarFilas,
  leerArchivo,
  listarPadron,
  plantilla,
  quitarEstudiantes,
  reincorporarEstudiante,
  revisarFilas,
} from './padron.service.js';

// Entradas ya validadas con zod en la ruta.

export async function getPadron(req: Request, res: Response): Promise<void> {
  responder(res, await listarPadron(req.query as unknown as ListarPadronQuery));
}

export async function postLeer(req: Request, res: Response): Promise<void> {
  if (!Buffer.isBuffer(req.body)) {
    throw AppError.solicitudInvalida('Envía el archivo como application/octet-stream');
  }
  const { nombre } = req.query as unknown as { nombre: string };
  responder(res, { filas: await leerArchivo(req.body, nombre) });
}

export async function postRevisar(req: Request, res: Response): Promise<void> {
  responder(res, await revisarFilas((req.body as { filas: FilaPadron[] }).filas));
}

export async function postImportar(req: Request, res: Response): Promise<void> {
  responder(res, await importarFilas((req.body as { filas: FilaPadron[] }).filas), 201);
}

export async function getPlantilla(_req: Request, res: Response): Promise<void> {
  const archivo = await plantilla();
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  res.setHeader('Content-Disposition', 'attachment; filename="plantilla-padron.xlsx"');
  res.setHeader('Cache-Control', 'no-store');
  res.send(archivo);
}

export async function postEstudiante(req: Request, res: Response): Promise<void> {
  responder(res, await agregarEstudiante(req.body as DatosEstudiantePadron), 201);
}

export async function patchEstudiante(req: Request, res: Response): Promise<void> {
  responder(res, await editarEstudiante(Number(req.params.id), req.body as DatosEstudiantePadron));
}

export async function postQuitar(req: Request, res: Response): Promise<void> {
  responder(res, await quitarEstudiantes((req.body as { ids: number[] }).ids));
}

export async function postReincorporar(req: Request, res: Response): Promise<void> {
  responder(res, await reincorporarEstudiante(Number(req.params.id)));
}
