/**
 * Calendario de Lima, sin reloj propio: todo recibe la fecha. Peru no tiene horario de
 * verano desde 1994, asi que el desfase es fijo (UTC-5) y no hace falta Intl para
 * convertir; eso hace estas funciones exactas y faciles de probar.
 */
const DESFASE_MS = -5 * 60 * 60 * 1000;
const DIA_MS = 24 * 60 * 60 * 1000;

/** El mismo instante visto como reloj de pared de Lima (en los campos UTC del Date). */
const enPared = (instante: Date): Date => new Date(instante.getTime() + DESFASE_MS);

/** "AAAA-MM-DD" del dia en Lima en que cae el instante. */
export function fechaLima(instante: Date): string {
  return enPared(instante).toISOString().slice(0, 10);
}

/** Dia de la semana ISO en Lima: 1 = lunes ... 7 = domingo. */
export function diaSemanaLima(instante: Date): number {
  const dia = enPared(instante).getUTCDay();
  return dia === 0 ? 7 : dia;
}

/** Instante en que el reloj de Lima marca `hora` ("HH:MM") el dia `fecha` ("AAAA-MM-DD"). */
export function instanteLima(fecha: string, hora = '00:00'): Date {
  return new Date(new Date(`${fecha}T${hora}:00Z`).getTime() - DESFASE_MS);
}

/** Dia siguiente de una fecha "AAAA-MM-DD". */
export function diaSiguiente(fecha: string): string {
  return new Date(new Date(`${fecha}T00:00:00Z`).getTime() + DIA_MS).toISOString().slice(0, 10);
}

/** "HH:MM" de una columna TIME (Prisma la entrega como Date de 1970-01-01 en UTC). */
export function horaDeColumna(valor: Date): string {
  return valor.toISOString().slice(11, 16);
}

/** "AAAA-MM-DD" de una columna DATE (Prisma la entrega a medianoche UTC). */
export function fechaDeColumna(valor: Date): string {
  return valor.toISOString().slice(0, 10);
}

/**
 * Suma dias habiles (lunes a viernes en Lima) conservando la hora: un paso que empieza el
 * viernes a las 10:00 con 1 dia habil vence el lunes a las 10:00. No descuenta feriados.
 */
export function sumarDiasHabiles(inicio: Date, dias: number): Date {
  let actual = inicio.getTime();
  let contados = 0;
  while (contados < dias) {
    actual += DIA_MS;
    if (diaSemanaLima(new Date(actual)) <= 5) contados += 1;
  }
  return new Date(actual);
}
