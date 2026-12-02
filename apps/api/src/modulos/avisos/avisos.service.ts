import { AppError } from '../../lib/app-error.js';
import { prisma, type ClienteTransaccion } from '../../lib/prisma.js';
import type { AvisoApp, AvisoNuevo, ListaAvisos } from './avisos.schema.js';

/**
 * Avisos dentro de la app: las filas de notificaciones con canal APP. Los crean otros
 * servicios en su propia transaccion (crearAvisos); aqui se listan y se marcan como leidos.
 */

const LIMITE = 50;
const selectAviso = {
  id: true,
  titulo: true,
  cuerpo: true,
  enlace: true,
  leida: true,
  creadaEn: true,
} as const;

/** Los mios: primero los no leidos, y dentro de cada grupo los mas nuevos. */
export async function listarMios(usuarioId: number): Promise<ListaAvisos<Date>> {
  const donde = { usuarioId, canal: 'APP' as const };
  const [avisos, noLeidos] = await Promise.all([
    prisma.notificacion.findMany({
      where: donde,
      orderBy: [{ leida: 'asc' }, { creadaEn: 'desc' }, { id: 'desc' }],
      take: LIMITE,
      select: selectAviso,
    }),
    prisma.notificacion.count({ where: { ...donde, leida: false } }),
  ]);
  return { avisos, noLeidos };
}

/** Solo los propios: el de otra persona no existe para quien pregunta (404). */
export async function marcarLeido(id: number, usuarioId: number): Promise<AvisoApp<Date>> {
  const { count } = await prisma.notificacion.updateMany({
    where: { id, usuarioId, canal: 'APP' },
    data: { leida: true },
  });
  if (count === 0) throw AppError.noEncontrado('Aviso no encontrado');
  return prisma.notificacion.findUniqueOrThrow({ where: { id }, select: selectAviso });
}

/** Crea el mismo aviso para cada persona (sin repetir). */
export async function crearAvisos(tx: ClienteTransaccion, aviso: AvisoNuevo): Promise<void> {
  const usuarioIds = [...new Set(aviso.usuarioIds)];
  if (usuarioIds.length === 0) return;
  await tx.notificacion.createMany({
    data: usuarioIds.map((usuarioId) => ({
      usuarioId,
      canal: 'APP' as const,
      titulo: aviso.titulo,
      cuerpo: aviso.cuerpo,
      enlace: aviso.enlace,
    })),
  });
}
