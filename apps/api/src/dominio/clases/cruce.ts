/**
 * Clases afectadas: que clases pierde cada participante en un rango de tiempo. Funcion
 * PURA: recibe los horarios ya leidos de la base y el rango; no consulta nada ni mira el
 * reloj. Todo se interpreta en hora de Lima.
 *
 * Una clase cuenta si se solapa con el rango: empieza antes de que el rango termine y
 * termina despues de que el rango empieza. Los bordes no cuentan: una clase que termina
 * justo cuando empieza el evento no se pierde.
 */
import { diaSemanaLima, diaSiguiente, fechaLima, instanteLima } from '../tiempo-lima.js';

export interface HorarioClase {
  curso: { id: number; codigo: string; nombre: string };
  docente: { id: number; nombres: string; apellidos: string };
  /** ISO 8601: 1 = lunes ... 7 = domingo. */
  diaSemana: number;
  /** "HH:MM" en Lima. */
  horaInicio: string;
  horaFin: string;
}

export interface HorariosParticipante<P> {
  participante: P;
  horarios: HorarioClase[];
}

export interface Rango {
  desde: Date;
  hasta: Date;
}

export interface ClasePerdida {
  curso: HorarioClase['curso'];
  docente: HorarioClase['docente'];
  /** "AAAA-MM-DD" en Lima. */
  fecha: string;
  horaInicio: string;
  horaFin: string;
}

export interface ClasesDeParticipante<P> {
  participante: P;
  clases: ClasePerdida[];
}

/** Rango que cubre dias completos de Lima: desde las 00:00 de `desde` hasta el fin de `hasta`. */
export function rangoDeDias(desde: string, hasta: string): Rango {
  return { desde: instanteLima(desde), hasta: instanteLima(diaSiguiente(hasta)) };
}

export function cruzarClases<P>(
  participantes: HorariosParticipante<P>[],
  rango: Rango,
): ClasesDeParticipante<P>[] {
  if (rango.hasta.getTime() <= rango.desde.getTime()) {
    return participantes.map(({ participante }) => ({ participante, clases: [] }));
  }

  // Dias de Lima que toca el rango (el ultimo puede ser solo un instante: se filtra luego).
  const dias: { fecha: string; diaSemana: number }[] = [];
  const ultimo = fechaLima(rango.hasta);
  for (let fecha = fechaLima(rango.desde); fecha <= ultimo; fecha = diaSiguiente(fecha)) {
    dias.push({ fecha, diaSemana: diaSemanaLima(instanteLima(fecha, '12:00')) });
  }

  return participantes.map(({ participante, horarios }) => {
    const clases: ClasePerdida[] = [];
    for (const { fecha, diaSemana } of dias) {
      for (const h of horarios) {
        if (h.diaSemana !== diaSemana) continue;
        const inicio = instanteLima(fecha, h.horaInicio);
        const fin = instanteLima(fecha, h.horaFin);
        if (inicio < rango.hasta && fin > rango.desde) {
          clases.push({
            curso: h.curso,
            docente: h.docente,
            fecha,
            horaInicio: h.horaInicio,
            horaFin: h.horaFin,
          });
        }
      }
    }
    clases.sort(
      (a, b) =>
        a.fecha.localeCompare(b.fecha) ||
        a.horaInicio.localeCompare(b.horaInicio) ||
        a.curso.codigo.localeCompare(b.curso.codigo),
    );
    return { participante, clases };
  });
}
