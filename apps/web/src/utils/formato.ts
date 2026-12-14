/**
 * Formato de fechas, cifras y nombres para la web. Todo con Intl en la zona de Lima: nada
 * de librerias de fechas. Las fechas sin hora ("AAAA-MM-DD") son dias de Lima.
 */
import type { PersonaBreve } from '@convoca/compartido';

const ZONA = 'America/Lima';
const LOCALE = 'es-PE';

const formateador = (opciones: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(LOCALE, { timeZone: ZONA, ...opciones });

const fCorta = formateador({ day: 'numeric', month: 'short', year: 'numeric' });
const fLarga = formateador({ weekday: 'long', day: 'numeric', month: 'long' });
const fDiaMes = formateador({ day: 'numeric', month: 'short' });
const fHora = formateador({ hour: '2-digit', minute: '2-digit', hour12: false });
const fPartes = formateador({ day: '2-digit', month: 'short', year: 'numeric' });

/** Un "AAAA-MM-DD" como instante (mediodia de Lima, lejos de cualquier borde). */
const desdeDia = (dia: string): Date => new Date(`${dia}T12:00:00-05:00`);
const aFecha = (valor: string): Date => (valor.length === 10 ? desdeDia(valor) : new Date(valor));

export const nombre = (p: Pick<PersonaBreve, 'nombres' | 'apellidos'>): string =>
  `${p.nombres} ${p.apellidos}`;

export const iniciales = (p: Pick<PersonaBreve, 'nombres' | 'apellidos'>): string =>
  `${p.nombres.charAt(0)}${p.apellidos.charAt(0)}`.toUpperCase();

/** "AAAA-MM-DD" del dia de Lima en que cae el instante (en-CA ya formatea asi). */
export function isoDeLima(instante: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instante);
}

export const hoyEnLima = (ahora = new Date()): string => isoDeLima(ahora);

/** "9 dic. 2026" */
export const fechaCorta = (valor: string): string => fCorta.format(aFecha(valor));

/** "miércoles, 9 de diciembre" */
export const fechaLarga = (valor: string): string => fLarga.format(aFecha(valor));

/** "9 dic., 10:30" */
export const fechaHora = (valor: string): string =>
  `${fDiaMes.format(aFecha(valor))}, ${fHora.format(aFecha(valor))}`;

export const hora = (valor: string): string => fHora.format(aFecha(valor));

/** Para la fecha grande de TarjetaEvento: { dia: "09", mes: "dic", anio: "2026" }. */
export function partesFecha(valor: string): { dia: string; mes: string; anio: string } {
  const partes = fPartes.formatToParts(aFecha(valor));
  const de = (tipo: Intl.DateTimeFormatPartTypes) =>
    partes.find((p) => p.type === tipo)?.value ?? '';
  return { dia: de('day'), mes: de('month').replace('.', ''), anio: de('year') };
}

/** "9 – 11 dic. 2026", "28 dic. 2026 – 2 ene. 2027" o un solo dia. */
export function rangoFechas(inicio: string, fin: string): string {
  const a = aFecha(inicio);
  const b = aFecha(fin);
  if (isoDeLima(a) === isoDeLima(b)) return fCorta.format(a);
  const rango = new Intl.DateTimeFormat(LOCALE, {
    timeZone: ZONA,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return rango.formatRange(a, b);
}

const relativo = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });

/** "hace 5 minutos", "ayer", "hace 3 días". */
export function haceCuanto(valor: string, ahora = new Date()): string {
  const segundos = Math.round((aFecha(valor).getTime() - ahora.getTime()) / 1000);
  const abs = Math.abs(segundos);
  if (abs < 60) return 'hace un momento';
  if (abs < 3600) return relativo.format(Math.round(segundos / 60), 'minute');
  if (abs < 86_400) return relativo.format(Math.round(segundos / 3600), 'hour');
  if (abs < 30 * 86_400) return relativo.format(Math.round(segundos / 86_400), 'day');
  return fechaCorta(valor);
}

/** "S/ 150.00", "Gratis". */
export function precio(costo: string | null, moneda: string): string {
  if (costo === null || Number(costo) === 0) return 'Gratis';
  return new Intl.NumberFormat(LOCALE, { style: 'currency', currency: moneda }).format(
    Number(costo),
  );
}

export const plural = (n: number, uno: string, varios: string): string =>
  `${n} ${n === 1 ? uno : varios}`;

// --- Cifras del centro de mando ------------------------------------------------

const entero = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
const soles = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'PEN',
  maximumFractionDigits: 0,
});
const fMes = formateador({ month: 'short' });

/** "1,250" */
export const cifra = (n: number): string => entero.format(n);

/** "S/ 1,250" (sin centimos: es un tablero, no un recibo). */
export const enSoles = (n: number): string => soles.format(n);

/** "ago" para "2026-08". */
export const mesCorto = (mes: string): string =>
  fMes.format(desdeDia(`${mes}-15`)).replace('.', '');

/** Duracion legible de un tiempo de respuesta: "6 h", "1,5 d". */
export function duracionHoras(horas: number): string {
  if (horas < 1) return `${Math.max(1, Math.round(horas * 60))} min`;
  if (horas < 48) return `${Math.round(horas)} h`;
  return `${new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 }).format(horas / 24)} d`;
}

/** Porcentaje entero, "38 %". */
export const porcentaje = (parte: number, total: number): string =>
  `${total === 0 ? 0 : Math.round((parte / total) * 100)} %`;

/** "menos de un día", "unos 3 días", "unas 2 semanas". */
export function tiempoTipico(horas: number): string {
  if (horas < 24) return 'menos de un día';
  const dias = Math.round(horas / 24);
  if (dias === 1) return 'un día';
  if (dias < 14) return `unos ${dias} días`;
  return `unas ${Math.round(dias / 7)} semanas`;
}

const fAgenda = formateador({ weekday: 'short', day: 'numeric', month: 'short' });

/** Encabezado de un dia en la agenda de clases: "lun 14 dic". */
export const diaDeAgenda = (dia: string): string =>
  fAgenda.format(desdeDia(dia)).replace(/[.,]/g, '');

/** "3 días hábiles"; con 0, que recién llegó. */
export const diasEnTexto = (dias: number): string =>
  dias === 0 ? 'Recién llegó' : dias === 1 ? '1 día hábil' : `${dias} días hábiles`;
