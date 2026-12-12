/**
 * Un evento como archivo iCalendar (RFC 5545), para "Agregar a mi calendario". Puro: recibe
 * todo, incluido el instante en que se genera (DTSTAMP).
 */

export interface EventoParaCalendario {
  id: number;
  titulo: string;
  descripcion: string;
  fechaInicio: Date;
  fechaFin: Date;
  inscripcionCierra: Date | null;
  lugar: string | null;
  /** Enlace a la ficha en Convoca. */
  url: string;
}

/** 20261209T130000Z */
const enUtc = (fecha: Date): string => `${fecha.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;

/** Texto de una propiedad: \\ ; , y saltos de linea escapados. */
const escapar = (texto: string): string =>
  texto.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

const codificador = new TextEncoder();

/**
 * Corta una linea en trozos de hasta 75 octetos (no caracteres: una tilde son dos) y sigue
 * cada trozo con CRLF y un espacio. Nunca parte un caracter por la mitad.
 */
export function plegar(linea: string): string {
  const trozos: string[] = [];
  let actual = '';
  let octetos = 0;
  for (const caracter of linea) {
    const tamano = codificador.encode(caracter).length;
    const limite = trozos.length === 0 ? 75 : 74; // el espacio inicial cuenta
    if (octetos + tamano > limite) {
      trozos.push(actual);
      actual = '';
      octetos = 0;
    }
    actual += caracter;
    octetos += tamano;
  }
  trozos.push(actual);
  return trozos.join('\r\n ');
}

export function icsDeEvento(evento: EventoParaCalendario, ahora: Date): string {
  const cierre = evento.inscripcionCierra
    ? `Inscripciones hasta el ${new Intl.DateTimeFormat('es-PE', {
        timeZone: 'America/Lima',
        day: 'numeric',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(evento.inscripcionCierra)} (hora de Lima).\n\n`
    : '';
  const lineas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//EFPISC UNDAC//Convoca//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:evento-${evento.id}@convoca`,
    `DTSTAMP:${enUtc(ahora)}`,
    `DTSTART:${enUtc(evento.fechaInicio)}`,
    `DTEND:${enUtc(evento.fechaFin)}`,
    `SUMMARY:${escapar(evento.titulo)}`,
    `DESCRIPTION:${escapar(`${cierre}${evento.descripcion}\n\n${evento.url}`)}`,
    ...(evento.lugar ? [`LOCATION:${escapar(evento.lugar)}`] : []),
    `URL:${evento.url}`,
    // Un recordatorio un dia antes.
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapar(evento.titulo)}`,
    'TRIGGER:-P1D',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lineas.map(plegar).join('\r\n')}\r\n`;
}

/** Nombre de archivo para Content-Disposition: solo letras y numeros ASCII. */
export function nombreIcs(titulo: string): string {
  const base = titulo
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${base || 'evento'}.ics`;
}
