import type { Request, Response } from 'express';
import { AppError } from '../../lib/app-error.js';
import { responder } from '../../lib/respuesta.js';
import type { UsuarioAutenticado } from '../auth/auth.schema.js';
import type {
  AgregarParticipante,
  BuscarEstudiantesQuery,
  CrearSolicitud,
  EditarSolicitud,
  ListarMisSolicitudesQuery,
} from './solicitudes.schema.js';
import {
  agregarParticipante,
  buscarEstudiantes,
  crearSolicitud,
  editarSolicitud,
  eliminarSolicitud,
  listarMias,
  obtenerDetalle,
  quitarParticipante,
} from './solicitudes.service.js';

/** params ya validados con zod en la ruta. */
const idDe = (req: Request): number => Number(req.params.id);

function usuarioDe(req: Request): UsuarioAutenticado {
  if (!req.usuario) throw AppError.noAutenticado();
  return req.usuario;
}

export async function postSolicitud(req: Request, res: Response): Promise<void> {
  responder(res, await crearSolicitud(req.body as CrearSolicitud, usuarioDe(req)), 201);
}

export async function getMias(req: Request, res: Response): Promise<void> {
  const consulta = req.query as unknown as ListarMisSolicitudesQuery;
  responder(res, await listarMias(consulta, usuarioDe(req)));
}

export async function getSolicitud(req: Request, res: Response): Promise<void> {
  responder(res, await obtenerDetalle(idDe(req), usuarioDe(req)));
}

export async function patchSolicitud(req: Request, res: Response): Promise<void> {
  responder(res, await editarSolicitud(idDe(req), req.body as EditarSolicitud, usuarioDe(req)));
}

export async function deleteSolicitud(req: Request, res: Response): Promise<void> {
  responder(res, await eliminarSolicitud(idDe(req), usuarioDe(req)));
}

export async function postParticipante(req: Request, res: Response): Promise<void> {
  const cuerpo = req.body as AgregarParticipante;
  responder(res, await agregarParticipante(idDe(req), cuerpo, usuarioDe(req)), 201);
}

export async function deleteParticipante(req: Request, res: Response): Promise<void> {
  const participanteId = Number(req.params.participanteId);
  responder(res, await quitarParticipante(idDe(req), participanteId, usuarioDe(req)));
}

export async function getEstudiantes(req: Request, res: Response): Promise<void> {
  const consulta = req.query as unknown as BuscarEstudiantesQuery;
  responder(res, await buscarEstudiantes(consulta));
}
