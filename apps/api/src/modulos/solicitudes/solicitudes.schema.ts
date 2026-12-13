import { z } from 'zod';
import type {
  DetalleSolicitud as DetalleSolicitudCompartido,
  PaginaSolicitudes as PaginaSolicitudesCompartida,
  SolicitudResumen as SolicitudResumenCompartido,
} from '@convoca/compartido';

/** Entrada y salida compartidas con la web; aqui queda lo que solo usa la API. */
export {
  ESTADOS_EDITABLES,
  agregarParticipanteSchema,
  buscarEstudiantesQuerySchema,
  crearSolicitudSchema,
  editarSolicitudSchema,
  listarMisSolicitudesQuerySchema,
  type AgregarParticipante,
  type BuscarEstudiantesQuery,
  type CrearSolicitud,
  type EditarSolicitud,
  type EstudianteBuscado,
  type ListarMisSolicitudesQuery,
  type ParticipanteSolicitud,
} from '@convoca/compartido';

export const idSolicitudParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const participanteParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
  participanteId: z.coerce.number().int().positive(),
});

/** Cursor de /mias: (creadaEn, id) del ultimo elemento, de la mas nueva a la mas vieja. */
export const cursorSolicitudesSchema = z.object({
  v: z.iso.datetime(),
  id: z.number().int().positive(),
});

export type CursorSolicitudes = z.infer<typeof cursorSolicitudesSchema>;
export type DetalleSolicitud = DetalleSolicitudCompartido<Date>;
export type SolicitudResumen = SolicitudResumenCompartido<Date>;
export type PaginaSolicitudes = PaginaSolicitudesCompartida<Date>;
