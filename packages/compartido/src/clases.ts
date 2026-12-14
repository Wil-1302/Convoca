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
  /**
   * Participantes con cuenta de quienes no hay ningun horario (ni matricula ni curso que
   * dicten): de ellos no se sabe que clases pierden, que no es lo mismo que ninguna.
   */
  sinHorario: number;
  /** Totales para el resumen ("se pierden 14 clases de 5 cursos"). */
  total: { clases: number; cursos: number };
}

/**
 * Si la solicitud muestra el panel de clases que se pierden: solo cuando el tipo tiene fechas
 * (pide salida y retorno) o la solicitud va a un evento (sus fechas dan el rango). Un tipo sin
 * fechas no pierde clases que calcular, asi que no se muestra ni el aviso de que faltan.
 */
export function muestraClasesAfectadas(
  tipo: { pideFechas: boolean },
  solicitud: { evento: unknown },
): boolean {
  return tipo.pideFechas || solicitud.evento != null;
}
