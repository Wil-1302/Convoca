import type { Request, Response } from 'express';
import { AppError } from '../../lib/app-error.js';
import { responder } from '../../lib/respuesta.js';
import type { UsuarioAutenticado } from '../auth/auth.schema.js';
import type {
  CrearEvento,
  EditarEvento,
  ListarEventosQuery,
  RechazarEvento,
} from './eventos.schema.js';
import { nombreIcs } from '../../dominio/calendario.js';
import {
  calendarioDe,
  cancelarInscripcion,
  crearEvento,
  editarEvento,
  inscribirse,
  leerPortada,
  listarEquipos,
  listarEventos,
  obtenerFicha,
  rechazarEvento,
  subirPortada,
  verificarEvento,
} from './eventos.service.js';

/** "https://servidor[:puerto]" tal como lo pidio el cliente (detras de nginx, el suyo). */
export const origenDe = (req: Request): string => `${req.protocol}://${req.host}`;

/** params ya validados por idEventoParamsSchema. */
const idDe = (req: Request): number => Number(req.params.id);

function usuarioDe(req: Request): UsuarioAutenticado {
  if (!req.usuario) throw AppError.noAutenticado();
  return req.usuario;
}

export async function getEventos(req: Request, res: Response): Promise<void> {
  const consulta = req.query as unknown as ListarEventosQuery;
  responder(res, await listarEventos(consulta, req.usuario));
}

export async function getEvento(req: Request, res: Response): Promise<void> {
  responder(res, await obtenerFicha(idDe(req), req.usuario));
}

export async function postEvento(req: Request, res: Response): Promise<void> {
  responder(res, await crearEvento(req.body as CrearEvento, usuarioDe(req)), 201);
}

export async function patchEvento(req: Request, res: Response): Promise<void> {
  responder(res, await editarEvento(idDe(req), req.body as EditarEvento, usuarioDe(req)));
}

export async function postVerificar(req: Request, res: Response): Promise<void> {
  responder(res, await verificarEvento(idDe(req), usuarioDe(req)));
}

export async function postRechazar(req: Request, res: Response): Promise<void> {
  const { motivo } = req.body as RechazarEvento;
  responder(res, await rechazarEvento(idDe(req), motivo, usuarioDe(req)));
}

export async function postInscripcion(req: Request, res: Response): Promise<void> {
  responder(res, await inscribirse(idDe(req), usuarioDe(req)), 201);
}

export async function deleteInscripcion(req: Request, res: Response): Promise<void> {
  responder(res, await cancelarInscripcion(idDe(req), usuarioDe(req)));
}

export async function getEquipos(req: Request, res: Response): Promise<void> {
  responder(res, await listarEquipos(idDe(req), req.usuario));
}

export async function postPortada(req: Request, res: Response): Promise<void> {
  responder(res, await subirPortada(req.body, usuarioDe(req)), 201);
}

export async function getPortada(req: Request, res: Response): Promise<void> {
  const { contenido, tipo } = await leerPortada(idDe(req), String(req.params.archivo));
  res.setHeader('Content-Type', tipo);
  // La URL cambia cuando cambia la portada: se puede guardar para siempre.
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  contenido.pipe(res);
}

export async function getCalendario(req: Request, res: Response): Promise<void> {
  const { ics, titulo } = await calendarioDe(idDe(req), req.usuario, origenDe(req));
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${nombreIcs(titulo)}"`);
  res.send(ics);
}
