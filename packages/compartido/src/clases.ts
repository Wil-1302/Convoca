import type { PersonaBreve } from './eventos.js';

/** Clases que cada participante pierde por una solicitud (hora de Lima). */
export interface ClaseAfectada {
  curso: { id: number; codigo: string; nombre: string };
  docente: PersonaBreve;
  /** "AAAA-MM-DD". */
  fecha: string;
  /** "HH:MM". */
  horaInicio: string;
  horaFin: string;
}

export interface ClasesAfectadas<TFecha = string> {
  /** De donde sale el rango: las fechas de la solicitud o, si faltan, las del evento. */
  origen: 'SOLICITUD' | 'EVENTO' | 'SIN_FECHAS';
  desde: TFecha | null;
  hasta: TFecha | null;
  participantes: { usuario: PersonaBreve; clases: ClaseAfectada[] }[];
  /**
   * Participantes que todavia no crean su cuenta: sus clases no se conocen hasta que la
   * crean (y se cuentan desde entonces, porque se calculan al pedirlas).
   */
  sinCuenta: number;
  /** Totales para el resumen ("se pierden 14 clases de 5 cursos"). */
  total: { clases: number; cursos: number };
}
