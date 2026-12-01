// TEMPORAL: ver temporal.schema.ts.
import { AppError } from '../../lib/app-error.js';
import { prisma } from '../../lib/prisma.js';
import type { ResumenSolicitud } from './temporal.schema.js';

export async function obtenerResumenSolicitud(id: number): Promise<ResumenSolicitud> {
  const solicitud = await prisma.solicitud.findUnique({
    where: { id },
    select: { id: true, codigo: true, estado: true, pasoActual: true },
  });
  if (!solicitud) throw AppError.noEncontrado('Solicitud no encontrada');
  return solicitud;
}
