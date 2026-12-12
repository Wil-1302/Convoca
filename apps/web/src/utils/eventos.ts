/**
 * Funciones puras de los eventos en la web: lugar, cierre, cuentas regresivas, enlaces para
 * compartir y meses del calendario. Todo en hora de Lima.
 */
import {
  sugerenciaEventoSchema,
  type EventoResumen,
  type SugerenciaEvento,
} from '@convoca/compartido';
import { fechaLarga } from './formato';

const SEGUNDO = 1000;
const MINUTO = 60 * SEGUNDO;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;

/** "Auditorio, Huancayo", "En línea" o "Sede por confirmar". */
export function lugarCorto(evento: Pick<EventoResumen, 'modalidad' | 'sede' | 'ciudad'>): string {
  if (evento.modalidad === 'VIRTUAL') return 'En línea';
  return [evento.sede, evento.ciudad].filter(Boolean).join(', ') || 'Sede por confirmar';
}

/** Lo que dice la marca, o null si faltan mas de 7 dias (o ya cerro). */
export function textoCierre(
  cierre: string,
  ahora: number,
): { texto: string; vivo: boolean } | null {
  const falta = new Date(cierre).getTime() - ahora;
  if (falta <= 0 || falta > 7 * DIA) return null;
  if (falta < 48 * HORA) {
    const horas = Math.max(1, Math.floor(falta / HORA));
    return { texto: horas === 1 ? 'Cierra en menos de 1 h' : `Cierra en ${horas} h`, vivo: true };
  }
  const dias = Math.ceil(falta / DIA);
  return { texto: `Cierra en ${dias} días`, vivo: false };
}

/** Dias, horas, minutos y segundos que faltan (todo en 0 si ya paso). */
export function faltaPara(cierre: string, ahora: number) {
  const ms = Math.max(0, new Date(cierre).getTime() - ahora);
  return {
    ms,
    dias: Math.floor(ms / DIA),
    horas: Math.floor((ms % DIA) / HORA),
    minutos: Math.floor((ms % HORA) / MINUTO),
    segundos: Math.floor((ms % MINUTO) / SEGUNDO),
  };
}

/** Enlace a un mapa con la busqueda de la sede: sin mapa incrustado (ni su peso ni su rastreo). */
export function urlMapa(lugar: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lugar)}`;
}

/** El mensaje para WhatsApp: que es, hasta cuando y el enlace (la vista previa pone la portada). */
export function urlWhatsApp(
  evento: { id: number; titulo: string; inscripcionCierra: string | null },
  origen: string,
): string {
  const hasta = evento.inscripcionCierra
    ? `\nInscripciones hasta el ${fechaLarga(evento.inscripcionCierra)}.`
    : '';
  const texto = `${evento.titulo}${hasta}\n${origen}/eventos/${evento.id}`;
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}

const nombreMes = new Intl.DateTimeFormat('es-PE', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "2026-12" → 1 de diciembre a mediodia UTC (lejos de bordes). */
export const inicioMes = (mes: string): Date => new Date(`${mes}-01T12:00:00Z`);
export const diaIso = (fecha: Date): string => fecha.toISOString().slice(0, 10);

/** El mes vecino: "2026-12", 1 → "2027-01". */
export function mesVecino(mes: string, salto: number): string {
  const fecha = inicioMes(mes);
  fecha.setUTCMonth(fecha.getUTCMonth() + salto);
  return diaIso(fecha).slice(0, 7);
}

/** Primer y ultimo dia del mes ("AAAA-MM-DD"), para pedir sus eventos. */
export function rangoMes(mes: string): { desde: string; hasta: string } {
  const fin = inicioMes(mesVecino(mes, 1));
  fin.setUTCDate(0);
  return { desde: `${mes}-01`, hasta: diaIso(fin) };
}

export const tituloMes = (mes: string): string => {
  const texto = nombreMes.format(inicioMes(mes));
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};

/**
 * Lo que trae la navegacion (`state.sugerencia`), si es una sugerencia valida. Asi lo llenara
 * mas adelante una IA a partir de un enlace o un afiche: con valores y la lista de campos que
 * una persona tiene que revisar. Una sugerencia invalida se ignora entera.
 */
export function leerSugerencia(estado: unknown): SugerenciaEvento | null {
  if (typeof estado !== 'object' || estado === null || !('sugerencia' in estado)) return null;
  const resultado = sugerenciaEventoSchema.safeParse(estado.sugerencia);
  return resultado.success ? resultado.data : null;
}
