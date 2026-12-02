import { z } from 'zod';
import type { EstadoSolicitud, RolUsuario } from './enums.js';
import type { EventoResumen, PersonaBreve } from './eventos.js';

/**
 * Cadena de aprobacion: la bandeja de quien firma y su decision. La API valida con estos
 * esquemas y la web arma el formulario con ellos.
 */

/** Como se nombra cada rol ante el estudiante ("ahora la revisa Dirección de escuela"). */
export const NOMBRES_ROL: Record<RolUsuario, string> = {
  ESTUDIANTE: 'Estudiante',
  PROMOTOR: 'Promotoría',
  DOCENTE: 'Docente responsable',
  TUTOR: 'Tutoría',
  DIRECTOR: 'Dirección de escuela',
  DECANO: 'Decanato',
  SECRETARIA: 'Secretaría',
  ADMIN: 'Administración',
};

export const ACCIONES_DECISION = ['APROBAR', 'OBSERVAR', 'RECHAZAR'] as const;
export type AccionDecision = (typeof ACCIONES_DECISION)[number];

export const decisionSchema = z
  .object({
    accion: z.enum(ACCIONES_DECISION),
    comentario: z.string().trim().max(2000, 'El comentario es demasiado largo').default(''),
  })
  .refine((d) => d.accion === 'APROBAR' || d.comentario !== '', {
    error: 'Escribe un comentario: el estudiante necesita saber que corregir o por que',
    path: ['comentario'],
  });

export type DecisionEntrada = z.input<typeof decisionSchema>;
export type DecisionSolicitud = z.infer<typeof decisionSchema>;

/** Una solicitud que me toca firmar. */
export interface SolicitudEnBandeja<TFecha = string> {
  id: number;
  codigo: string;
  estado: EstadoSolicitud;
  pasoActual: number;
  /** Rol que firma el paso actual y si el paso es obligatorio. */
  paso: { rolAprobador: RolUsuario; obligatorio: boolean; diasLimite: number | null };
  /** Desde cuando espera y hasta cuando tiene plazo (null si el paso no tiene limite). */
  esperaDesde: TFecha;
  venceEn: TFecha | null;
  tipo: { codigo: string; nombre: string };
  solicitante: PersonaBreve;
  evento: { id: number; titulo: string } | null;
  participantes: number;
}

export interface Bandeja<TFecha = string> {
  solicitudes: SolicitudEnBandeja<TFecha>[];
  /** Solo para DIRECTOR: eventos PENDIENTES de verificar (vacio para los demas). */
  eventos: EventoResumen<TFecha>[];
}
