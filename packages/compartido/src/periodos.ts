import { z } from 'zod';

/**
 * Periodos academicos (26A, 26B...) como datos: los carga el admin o la direccion
 * en /admin/periodos y los tableros cuentan por el periodo vigente. No se solapan.
 */

const dia = z.iso.date('Usa una fecha AAAA-MM-DD');

/**
 * El nombre como lo escribe e-UNDAC: los dos ultimos digitos del anio y la letra del semestre
 * (A de marzo a julio, B de agosto a diciembre): 26A, 26B.
 */
export const FORMATO_PERIODO = /^\d{2}[AB]$/;

/** El nombre e-UNDAC del semestre de un anio: (2026, 'B') -> "26B". */
export const nombrePeriodo = (anio: number, semestre: 'A' | 'B'): string =>
  `${String(anio % 100).padStart(2, '0')}${semestre}`;

export const periodoSchema = z
  .object({
    nombre: z
      .string()
      .trim()
      .toUpperCase()
      .regex(FORMATO_PERIODO, 'Escríbelo como en e-UNDAC: el año en dos cifras y A o B, como 26A'),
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
