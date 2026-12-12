import { z } from 'zod';
import {
  ORDENES_EVENTOS,
  type EquipoDeEvento,
  type EventoResumen as EventoResumenCompartido,
  type FichaEvento as FichaEventoCompartida,
  type InscripcionEvento as InscripcionEventoCompartida,
  type PaginaEventos as PaginaEventosCompartida,
} from '@convoca/compartido';

/**
 * Los esquemas de entrada y los tipos de salida viven en @convoca/compartido (la web
 * valida sus formularios con los mismos). Aqui queda lo que solo usa la API.
 */
export {
  PORTADA,
  ROLES_CREAN_VERIFICADO,
  ROLES_VERIFICADORES,
  crearEventoSchema,
  editarEventoSchema,
  fechasEventoSchema,
  listarEventosQuerySchema,
  rechazarEventoSchema,
  type CrearEvento,
  type EditarEvento,
  type ListarEventosQuery,
  type OrdenEventos,
  type PersonaBreve,
  type RechazarEvento,
} from '@convoca/compartido';
export type { EquipoDeEvento };

export const idEventoParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

/** GET /:id/portada/:archivo, con el archivo como lo devuelve portadaDe(). */
export const portadaParamsSchema = idEventoParamsSchema.extend({
  archivo: z.string().regex(/^[0-9a-f-]{36}\.(webp|jpg|png)$/),
});

/** Contenido del cursor opaco (base64url de este JSON). */
export const cursorEventosSchema = z
  .object({
    o: z.enum(ORDENES_EVENTOS),
    v: z.iso.datetime().nullable(), // valor de la columna de orden del ultimo elemento
    id: z.number().int().positive(),
  })
  .refine((c) => c.o !== 'fechaInicio' || c.v !== null);

export type CursorEventos = z.infer<typeof cursorEventosSchema>;

// En la API las fechas son Date; express las serializa a ISO al responder.
export type EventoResumen = EventoResumenCompartido<Date>;
export type PaginaEventos = PaginaEventosCompartida<Date>;
export type FichaEvento = FichaEventoCompartida<Date>;
export type InscripcionEvento = InscripcionEventoCompartida<Date>;
