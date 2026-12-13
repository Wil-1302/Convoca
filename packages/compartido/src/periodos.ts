import { z } from 'zod';

/**
 * Periodos academicos (2026-I, 2026-II...) como datos: los carga el admin o la direccion
 * en /admin/periodos y los tableros cuentan por el periodo vigente. No se solapan.
 */

const dia = z.iso.date('Usa una fecha AAAA-MM-DD');

export const periodoSchema = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(3, 'Ponle un nombre, como 2026-I')
      .max(20, 'El nombre es demasiado largo'),
    inicio: dia,
    fin: dia,
  })
  .refine((p) => p.fin >= p.inicio, {
    error: 'El periodo tiene que terminar despues de empezar',
    path: ['fin'],
  });

export type PeriodoEntrada = z.input<typeof periodoSchema>;
export type PeriodoNuevo = z.infer<typeof periodoSchema>;

export interface PeriodoAcademico {
  id: number;
  nombre: string;
  /** Primer y ultimo dia, "AAAA-MM-DD" (dias de Lima). */
  inicio: string;
  fin: string;
}

/** Roles que cargan los periodos. */
export const ROLES_PERIODOS = ['ADMIN', 'DIRECTOR'] as const;
