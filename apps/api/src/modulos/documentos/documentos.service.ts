import { createHash, randomUUID } from 'node:crypto';
import { env } from '../../config/env.js';
import { AppError } from '../../lib/app-error.js';
import { obtenerMinio } from '../../lib/clientes.js';
import { prisma, transaccion } from '../../lib/prisma.js';
import type { UsuarioAutenticado } from '../auth/auth.schema.js';
import {
  cargarParaEditar,
  obtenerDetalle,
  puedeVerSolicitud,
} from '../solicitudes/solicitudes.service.js';
import type { DetalleSolicitud } from '../solicitudes/solicitudes.schema.js';
import { aTipoPublico } from '../tipos-tramite/tipos-tramite.service.js';
import {
  MAXIMO_ADJUNTO_BYTES,
  NOMBRE_TIPO,
  esTipoAdjunto,
  tipoPorContenido,
  type TipoAdjunto,
} from '../../dominio/archivos.js';
import type { ArchivoDescarga, SubirAdjuntoQuery } from './documentos.schema.js';

/**
 * Adjuntos de una solicitud: el estudiante sube un archivo para un campo `archivo` de su
 * formulario y el id del documento queda en `datos[campo]`. Lo pueden descargar quienes ven
 * la solicitud. Los GENERADOS (constancias) llegaran con el worker.
 */

const EXTENSION: Record<TipoAdjunto, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
};

/**
 * 404 / 403 / 409 como al editar; 400 si el campo no es un archivo del formulario; 415 si
 * el tipo no es PDF, PNG o JPG. El objeto se sube a MinIO dentro de la transaccion: si la
 * transaccion falla despues, queda un objeto huerfano (no una fila sin archivo).
 */
export async function subirAdjunto(
  id: number,
  { campo, nombre }: SubirAdjuntoQuery,
  tipoMime: string,
  contenido: unknown,
  usuario: UsuarioAutenticado,
): Promise<DetalleSolicitud> {
  const tipo = tipoMime.split(';')[0]?.trim().toLowerCase() ?? '';
  await transaccion(async (tx) => {
    const solicitud = await cargarParaEditar(tx, id, usuario, 'adjuntar');
    const definicion = aTipoPublico(solicitud.tipoTramite).esquemaCampos.find(
      (c) => c.clave === campo,
    );
    if (definicion?.tipo !== 'archivo') {
      throw new AppError(400, 'CAMPO_INVALIDO', `El formulario no tiene un archivo "${campo}"`);
    }
    if (!esTipoAdjunto(tipo) || !Buffer.isBuffer(contenido)) {
      throw new AppError(415, 'TIPO_NO_ADMITIDO', 'Sube un PDF o una imagen PNG o JPG');
    }
    if (contenido.length === 0) throw new AppError(400, 'ARCHIVO_VACIO', 'El archivo esta vacio');
    if (contenido.length > MAXIMO_ADJUNTO_BYTES) {
      throw new AppError(413, 'ARCHIVO_DEMASIADO_GRANDE', 'El archivo pasa de 10 MB');
    }
    // La cabecera la escribe el cliente: el tipo se decide por los bytes.
    const real = tipoPorContenido(contenido);
    if (real === null) {
      throw new AppError(415, 'TIPO_NO_ADMITIDO', 'Sube un PDF o una imagen PNG o JPG');
    }
    if (real !== tipo) {
      throw new AppError(
        415,
        'TIPO_NO_COINCIDE',
        `El archivo dice ser ${NOMBRE_TIPO[tipo]} pero es ${NOMBRE_TIPO[real]}`,
      );
    }

    const archivoUrl = `adjuntos/${solicitud.codigo}/${randomUUID()}.${EXTENSION[tipo]}`;
    await obtenerMinio().putObject(env.MINIO_BUCKET, archivoUrl, contenido, contenido.length, {
      'Content-Type': tipo,
    });
    const documento = await tx.documento.create({
      data: {
        solicitudId: id,
        tipo: 'ADJUNTO',
        archivoUrl,
        hash: createHash('sha256').update(contenido).digest('hex'),
        nombreArchivo: nombre,
        tipoMime: tipo,
        tamanoBytes: contenido.length,
      },
      select: { id: true },
    });
    const datos =
      solicitud.datos !== null &&
      typeof solicitud.datos === 'object' &&
      !Array.isArray(solicitud.datos)
        ? solicitud.datos
        : {};
    await tx.solicitud.update({
      where: { id },
      data: { datos: { ...datos, [campo]: documento.id } },
    });
  });
  return obtenerDetalle(id, usuario);
}

/** 404 si no ve la solicitud o el documento no es de ella. */
export async function descargarAdjunto(
  id: number,
  documentoId: number,
  usuario: UsuarioAutenticado,
): Promise<ArchivoDescarga> {
  if (!(await puedeVerSolicitud(id, usuario))) {
    throw AppError.noEncontrado('Solicitud no encontrada');
  }
  const documento = await prisma.documento.findFirst({
    where: { id: documentoId, solicitudId: id },
    select: { archivoUrl: true, nombreArchivo: true, tipoMime: true, tamanoBytes: true },
  });
  if (!documento) throw AppError.noEncontrado('Archivo no encontrado');
  const contenido = await obtenerMinio().getObject(env.MINIO_BUCKET, documento.archivoUrl);
  return {
    contenido,
    nombre: documento.nombreArchivo ?? documento.archivoUrl.split('/').at(-1) ?? 'archivo',
    tipoMime: documento.tipoMime ?? 'application/octet-stream',
    tamanoBytes: documento.tamanoBytes,
  };
}
