import type { Request, Response } from 'express';
import { nombreAscii, nombreRfc8187 } from '../../dominio/archivos.js';
import { AppError } from '../../lib/app-error.js';
import { responder } from '../../lib/respuesta.js';
import type { SubirAdjuntoQuery } from './documentos.schema.js';
import { descargarAdjunto, subirAdjunto } from './documentos.service.js';

function usuarioDe(req: Request) {
  if (!req.usuario) throw AppError.noAutenticado();
  return req.usuario;
}

// params y query ya validados con zod en la ruta; el cuerpo es el archivo crudo.
export async function postAdjunto(req: Request, res: Response): Promise<void> {
  const detalle = await subirAdjunto(
    Number(req.params.id),
    req.query as unknown as SubirAdjuntoQuery,
    req.headers['content-type'] ?? '',
    req.body,
    usuarioDe(req),
  );
  responder(res, detalle, 201);
}

export async function getAdjunto(req: Request, res: Response): Promise<void> {
  const archivo = await descargarAdjunto(
    Number(req.params.id),
    Number(req.params.documentoId),
    usuarioDe(req),
  );
  res.setHeader('Content-Type', archivo.tipoMime);
  res.setHeader(
    'Content-Disposition',
    // RFC 6266: filename ASCII de respaldo y filename* con el nombre real en UTF-8.
    `inline; filename="${nombreAscii(archivo.nombre)}"; filename*=UTF-8''${nombreRfc8187(archivo.nombre)}`,
  );
  if (archivo.tamanoBytes !== null) res.setHeader('Content-Length', archivo.tamanoBytes);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  archivo.contenido.pipe(res);
}
