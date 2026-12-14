import type { ReactNode } from 'react';
import { cx } from './cx';
import { Bloque } from './Esqueleto';

function Dato({
  etiqueta,
  children,
  className,
}: {
  etiqueta: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    // Cada celda dibuja su borde de arriba y de la izquierda, corrido 1 px: los del borde
    // exterior quedan recortados y adentro queda una reticula fina.
    <div
      className={cx(
        '-mt-px -ml-px flex min-w-0 flex-col gap-1 border-t border-l border-borde px-4 py-3',
        className,
      )}
    >
      <dt className="text-[11px] font-medium tracking-[0.08em] text-texto-2 uppercase">
        {etiqueta}
      </dt>
      <dd className="min-w-0 text-[15px] leading-snug break-words">{children}</dd>
    </div>
  );
}

/**
 * Lo que quien firma necesita saber de un vistazo, arriba del detalle: quien pide, que,
 * para cuando y cuantas clases se pierden. Dos columnas en el movil, cuatro en escritorio.
 */
export function ResumenSolicitud({
  quien,
  acompanantes = 0,
  que,
  evento,
  cuando,
  clases,
  monto,
}: {
  quien: string;
  /** Cuantos mas van (tramite grupal). */
  acompanantes?: number;
  que: string;
  evento?: string | null;
  /** "del 14 al 16 dic." o la fecha del evento; null si no hay fechas. */
  cuando: string | null;
  /** Clases y cursos que se pierden; undefined mientras se calculan. */
  /** sinHorario: participantes de quienes no hay horario (no se sabe que pierden). */
  clases: { clases: number; cursos: number; sinHorario?: number } | undefined;
  /** El monto que pide, ya formateado, si el tramite lleva monto. */
  monto?: string | null;
}) {
  return (
    <dl className="grid grid-cols-2 overflow-hidden rounded-tarjeta border border-borde bg-superficie lg:grid-cols-4">
      <Dato etiqueta="Quién pide">
        <span className="font-medium">{quien}</span>
        {acompanantes > 0 && (
          <span className="block text-[13px] text-texto-2">
            y {acompanantes} {acompanantes === 1 ? 'compañero' : 'compañeros'}
          </span>
        )}
      </Dato>
      <Dato etiqueta="Qué">
        {que}
        {evento && <span className="block truncate text-[13px] text-texto-2">{evento}</span>}
        {monto && (
          <span className="block font-cifra text-[13px] text-texto tabular-nums">{monto}</span>
        )}
      </Dato>
      <Dato etiqueta="Para cuándo">
        {cuando ? (
          <span className="font-cifra tabular-nums">{cuando}</span>
        ) : (
          <span className="text-texto-2">Sin fechas</span>
        )}
      </Dato>
      <Dato etiqueta="Clases que pierde">
        {clases === undefined ? (
          <Bloque className="h-5 w-20" />
        ) : clases.clases === 0 && (clases.sinHorario ?? 0) > 0 ? (
          <span className="text-texto-2">Sin horario cargado</span>
        ) : clases.clases === 0 ? (
          <span>Ninguna</span>
        ) : (
          <span>
            <span className="font-cifra text-[20px] leading-none font-semibold tabular-nums">
              {clases.clases}
            </span>{' '}
            <span className="text-[13px] text-texto-2">
              de {clases.cursos} {clases.cursos === 1 ? 'curso' : 'cursos'}
            </span>
          </span>
        )}
      </Dato>
    </dl>
  );
}
