import {
  ACCION_CAMBIO_LOGISTICA,
  avisoCambioLogistica,
  camposLogisticaCambiados,
} from '@convoca/compartido';
import type { PrismaClient } from './bd.js';
import type { EventoNormalizado } from './normalizar.js';

export type Resultado = 'nuevo' | 'actualizado' | 'sin_cambios' | 'editado_a_mano';

export interface ResultadoGuardado {
  resultado: Resultado;
  /** Inscritos a los que se encolo un aviso porque cambiaron las fechas. */
  avisados: number;
}

export interface FuenteGuardada {
  id: number;
  autoVerificar: boolean;
}

/**
 * Idempotente por (fuenteId, fuenteExternaRef):
 *   - si no existe, lo crea (VERIFICADO si la fuente es autoVerificar; si no, PENDIENTE);
 *   - si existe y lo creo o edito una persona, no lo toca;
 *   - si el contenido de origen no cambio (mismo hash), no escribe nada;
 *   - si cambio, actualiza solo fechas, cierre y descripcion. Si el evento esta
 *     VERIFICADO, tiene inscritos y cambio alguna fecha, deja la fila en auditoria y un
 *     aviso por inscrito, igual que cuando lo edita el DIRECTOR (avisoCambioLogistica).
 * En dryRun decide lo mismo pero no escribe.
 */
export async function guardarEvento(
  prisma: PrismaClient,
  fuente: FuenteGuardada,
  evento: EventoNormalizado,
  hash: string,
  dryRun: boolean,
): Promise<ResultadoGuardado> {
  const existente = await prisma.evento.findUnique({
    where: {
      fuenteId_fuenteExternaRef: { fuenteId: fuente.id, fuenteExternaRef: evento.fuenteExternaRef },
    },
    select: {
      id: true,
      titulo: true,
      estado: true,
      creadoPorId: true,
      editadoAManoEn: true,
      fuenteHash: true,
      fechaInicio: true,
      fechaFin: true,
      inscripcionCierra: true,
      sede: true,
      ciudad: true,
    },
  });

  if (!existente) {
    if (!dryRun) {
      const { etiquetas, ...campos } = evento;
      await prisma.evento.create({
        data: {
          ...campos,
          fuenteId: fuente.id,
          fuenteHash: hash,
          estado: fuente.autoVerificar ? 'VERIFICADO' : 'PENDIENTE',
          etiquetas: {
            create: etiquetas.map((nombre) => ({
              etiqueta: { connectOrCreate: { where: { nombre }, create: { nombre } } },
            })),
          },
        },
      });
    }
    return { resultado: 'nuevo', avisados: 0 };
  }

  // creadoPorId nulo identifica lo que creo el agregador, pero un PATCH no lo cambia:
  // editadoAManoEn es lo que delata que una persona lo toco despues.
  if (existente.creadoPorId !== null || existente.editadoAManoEn !== null) {
    return { resultado: 'editado_a_mano', avisados: 0 };
  }
  if (existente.fuenteHash === hash) return { resultado: 'sin_cambios', avisados: 0 };

  const fechas = {
    fechaInicio: evento.fechaInicio,
    fechaFin: evento.fechaFin,
    inscripcionCierra: evento.inscripcionCierra,
  };
  const cambiados =
    existente.estado === 'VERIFICADO' ? camposLogisticaCambiados(existente, fechas) : [];
  const inscritos =
    cambiados.length > 0
      ? await prisma.inscripcion.findMany({
          where: { eventoId: existente.id, estado: { not: 'CANCELADA' } },
          select: { usuarioId: true },
        })
      : [];

  if (!dryRun) {
    await prisma.$transaction(async (tx) => {
      await tx.evento.update({
        where: { id: existente.id },
        data: { ...fechas, descripcion: evento.descripcion, fuenteHash: hash },
      });
      if (inscritos.length === 0) return;
      const aviso = avisoCambioLogistica(existente, existente, fechas, cambiados, inscritos.length);
      await tx.notificacion.createMany({
        data: inscritos.map(({ usuarioId }) => ({ usuarioId, ...aviso.notificacion })),
      });
      await tx.auditoria.create({
        data: {
          usuarioId: null, // accion del sistema: la fuente cambio el evento
          accion: ACCION_CAMBIO_LOGISTICA,
          entidad: 'eventos',
          entidadId: String(existente.id),
          ...aviso.auditoria,
        },
      });
    });
  }
  return { resultado: 'actualizado', avisados: inscritos.length };
}
