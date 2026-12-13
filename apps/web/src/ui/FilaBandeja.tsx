import {
  NOMBRES_ROL,
  diasDeEspera,
  semaforoDeEspera,
  type SolicitudEnBandeja,
} from '@convoca/compartido';
import { CalendarClock, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { fechaCorta, nombre, plural, precio } from '../utils/formato';
import { cx } from './cx';
import { Semaforo } from './mando/Semaforo';

const BORDE: Record<ReturnType<typeof semaforoDeEspera>, string> = {
  verde: 'bg-aprobado',
  ambar: 'bg-observado',
  rojo: 'bg-rechazado',
};

/**
 * Una solicitud que espera mi firma. Lo primero que se lee es cuanto lleva esperando (el
 * semaforo con los dias: color + cifra), despues quien pide que y para cuando. Toda la fila
 * lleva al detalle.
 */
export function FilaBandeja({
  solicitud: s,
  ahora = new Date(),
}: {
  solicitud: SolicitudEnBandeja;
  /** Para la galeria: el "hoy" con el que se cuentan los dias. */
  ahora?: Date;
}) {
  const desde = new Date(s.esperaDesde);
  const luz = semaforoDeEspera(desde, ahora);
  const dias = diasDeEspera(desde, ahora);
  return (
    <Link
      to={`/bandeja/${s.id}`}
      className="se-eleva group relative flex items-center gap-3 overflow-hidden rounded-tarjeta border border-borde bg-superficie py-3 pr-3 pl-4 hover:border-borde-fuerte sm:py-4 sm:pr-4 sm:pl-5"
    >
      <span aria-hidden className={cx('absolute inset-y-0 left-0 w-1', BORDE[luz])} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Semaforo luz={luz} dias={dias} />
          <span className="font-cifra text-[12px] tracking-[0.04em] text-texto-2">{s.codigo}</span>
        </div>
        <h2 className="text-[17px] leading-snug">
          {s.tipo.nombre} · {nombre(s.solicitante)}
          {s.participantes > 1 && (
            <span className="font-normal text-texto-2">
              {' '}
              y {plural(s.participantes - 1, 'compañero', 'compañeros')}
            </span>
          )}
        </h2>
        {s.evento && <p className="truncate text-[14px] text-texto-2">{s.evento.titulo}</p>}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-texto-2">
          {s.paraCuando && (
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock aria-hidden className="size-4" />
              Para el <span className="font-cifra tabular-nums">{fechaCorta(s.paraCuando)}</span>
            </span>
          )}
          {s.montoSolicitado && (
            <span>
              Pide{' '}
              <span className="font-cifra text-texto tabular-nums">
                {precio(s.montoSolicitado, 'PEN')}
              </span>
            </span>
          )}
          <span>
            Firmas como {NOMBRES_ROL[s.paso.rolAprobador]}
            {!s.paso.obligatorio && ' (opcional)'}
          </span>
        </div>
      </div>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-texto-3 group-hover:text-texto" />
    </Link>
  );
}
