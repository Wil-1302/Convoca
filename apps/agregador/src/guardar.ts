import type { PrismaClient } from './bd.js';
import type { EventoNormalizado } from './normalizar.js';

export type Resultado = 'nuevo' | 'actualizado' | 'sin_cambios' | 'editado_a_mano';

export interface FuenteGuardada {
  id: number;
  autoVerificar: boolean;
}

/**
 * Idempotente por (fuenteId, fuenteExternaRef):
 *   - si no existe, lo crea (VERIFICADO si la fuente es autoVerificar; si no, PENDIENTE);
 *   - si existe y lo creo o edito una persona, no lo toca;
 *   - si el contenido de origen no cambio (mismo hash), no escribe nada;
 *   - si cambio, actualiza solo fechas, cierre y descripcion.
 * En dryRun decide lo mismo pero no escribe.
 */
export async function guardarEvento(
  prisma: PrismaClient,
  fuente: FuenteGuardada,
  evento: EventoNormalizado,
  hash: string,
  dryRun: boolean,
): Promise<Resultado> {
  const existente = await prisma.evento.findUnique({
    where: {
      fuenteId_fuenteExternaRef: { fuenteId: fuente.id, fuenteExternaRef: evento.fuenteExternaRef },
    },
    select: { id: true, creadoPorId: true, editadoAManoEn: true, fuenteHash: true },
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
    return 'nuevo';
  }

  // creadoPorId nulo identifica lo que creo el agregador, pero un PATCH no lo cambia:
  // editadoAManoEn es lo que delata que una persona lo toco despues.
  if (existente.creadoPorId !== null || existente.editadoAManoEn !== null) return 'editado_a_mano';
  if (existente.fuenteHash === hash) return 'sin_cambios';

  if (!dryRun) {
    await prisma.evento.update({
      where: { id: existente.id },
      data: {
        fechaInicio: evento.fechaInicio,
        fechaFin: evento.fechaFin,
        inscripcionCierra: evento.inscripcionCierra,
        descripcion: evento.descripcion,
        fuenteHash: hash,
      },
    });
  }
  return 'actualizado';
}
