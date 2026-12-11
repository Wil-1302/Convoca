import type { EventoResumen } from '@convoca/compartido';
import { BadgeCheck, Globe2, Hourglass, MapPin, MonitorSmartphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { partesFecha, precio, rangoFechas } from '../utils/formato';
import { MODALIDADES, TIPOS_EVENTO } from './catalogos';
import { cx } from './cx';

/** De donde viene el evento: verificado por la escuela, importado, o aun sin verificar. */
export function MarcaOrigen({ evento }: { evento: Pick<EventoResumen, 'fuente' | 'estado'> }) {
  if (evento.fuente) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] text-texto-2">
        <Globe2 aria-hidden className="size-4 text-texto-3" />
        Importado de {evento.fuente}
      </span>
    );
  }
  if (evento.estado === 'VERIFICADO') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-apoyo">
        <BadgeCheck aria-hidden className="size-4" />
        Verificado por dirección
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-observado">
      <Hourglass aria-hidden className="size-4" />
      Esperando verificación
    </span>
  );
}

export function TarjetaEvento({ evento }: { evento: EventoResumen }) {
  const { dia, mes } = partesFecha(evento.fechaInicio);
  const modalidad = MODALIDADES[evento.modalidad];
  const lugar =
    evento.modalidad === 'VIRTUAL'
      ? 'En línea'
      : [evento.sede, evento.ciudad].filter(Boolean).join(', ') || 'Sede por confirmar';

  return (
    <Link
      to={`/eventos/${evento.id}`}
      className={cx(
        'group relative flex h-full overflow-hidden rounded-tarjeta border border-borde bg-superficie',
        'transition-[border-color] duration-150 ease-out hover:border-borde-fuerte',
      )}
    >
      <span aria-hidden className={cx('w-1.5 shrink-0', modalidad.franja)} />
      <div className="flex min-w-0 flex-1 gap-3 p-3 sm:p-4">
        <div className="flex w-14 shrink-0 flex-col items-center border-r border-borde pr-3 text-center">
          <span className="font-titulo text-[32px] leading-none font-semibold tabular-nums">
            {dia}
          </span>
          <span className="mt-1 text-[12px] font-semibold tracking-wide text-texto-2 uppercase">
            {mes}
          </span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <p className="text-[12px] font-semibold tracking-wide text-texto-2 uppercase">
            {TIPOS_EVENTO[evento.tipo]} · {modalidad.texto}
          </p>
          <h3 className="text-[17px] leading-snug group-hover:underline group-hover:decoration-texto/30 group-hover:underline-offset-4">
            {evento.titulo}
          </h3>
          <p className="truncate text-[13px] text-texto-2">{evento.organizador}</p>
          <p className="flex items-center gap-1.5 text-[13px] text-texto-2">
            {evento.modalidad === 'VIRTUAL' ? (
              <MonitorSmartphone aria-hidden className="size-4 shrink-0 text-texto-3" />
            ) : (
              <MapPin aria-hidden className="size-4 shrink-0 text-texto-3" />
            )}
            <span className="truncate">{lugar}</span>
          </p>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-2">
            <MarcaOrigen evento={evento} />
            <span className="text-[13px] text-texto-2 tabular-nums">
              {rangoFechas(evento.fechaInicio, evento.fechaFin)} ·{' '}
              {precio(evento.costo, evento.moneda)}
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
