import type { EventoResumen, PersonaBreve } from '@convoca/compartido';
import { BadgeCheck, Globe2, Hourglass, MapPin, MonitorSmartphone } from 'lucide-react';
import { memo } from 'react';
import { Link } from 'react-router-dom';
import { lugarCorto } from '../utils/eventos';
import { nombre, partesFecha, precio, rangoFechas } from '../utils/formato';
import { MODALIDADES, TIPOS_EVENTO } from './catalogos';
import { cx } from './cx';
import { MarcaCierre } from './MarcaCierre';
import { PortadaEvento } from './PortadaEvento';

/**
 * De donde viene el evento: verificado por la escuela, importado, o aun sin verificar. En la
 * ficha, con `verificadoPor`, dice quien lo verifico.
 */
export function MarcaOrigen({
  evento,
}: {
  evento: Pick<EventoResumen, 'fuente' | 'estado'> & { verificadoPor?: PersonaBreve | null };
}) {
  const quien = evento.estado === 'VERIFICADO' ? evento.verificadoPor : null;
  if (evento.fuente) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] text-texto-2">
        <Globe2 aria-hidden className="size-4 text-texto-3" />
        Importado de {evento.fuente}
        {quien && ` · verificado por ${nombre(quien)}`}
      </span>
    );
  }
  if (evento.estado === 'VERIFICADO') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-apoyo">
        <BadgeCheck aria-hidden className="size-4" />
        {quien ? `Verificado por ${nombre(quien)}` : 'Verificado por dirección'}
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

/**
 * Tarjeta de la cartelera: portada (con su caja reservada), fecha en cifras, tipo y modalidad,
 * nombre, lugar, de donde viene y, si faltan 7 dias o menos, cuando cierra la inscripcion.
 */
export const TarjetaEvento = memo(function TarjetaEvento({ evento }: { evento: EventoResumen }) {
  const { dia, mes } = partesFecha(evento.fechaInicio);
  const modalidad = MODALIDADES[evento.modalidad];
  const virtual = evento.modalidad === 'VIRTUAL';
  // La portada generada lleva el nombre y hace de titulo; con una imagen, va abajo.
  const generada = evento.portada === null;

  return (
    <Link
      to={`/eventos/${evento.id}`}
      className={cx(
        'group se-eleva flex h-full flex-col overflow-hidden rounded-tarjeta border border-borde bg-superficie',
        'hover:border-borde-fuerte',
      )}
    >
      <div className="relative">
        <PortadaEvento evento={evento} conTitulo etiquetaTitulo="h3" rotulo={false} />
        <span aria-hidden className={cx('absolute inset-x-0 bottom-0 h-1', modalidad.franja)} />
      </div>
      <div className="flex min-w-0 flex-1 gap-3 p-3 sm:p-4">
        <div className="flex w-12 shrink-0 flex-col items-center border-r border-borde pr-3 text-center">
          <span className="font-cifra text-[26px] leading-none font-medium tabular-nums">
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
          {!generada && (
            <h3 className="line-clamp-2 text-[17px] leading-snug group-hover:underline group-hover:decoration-texto/30 group-hover:underline-offset-4">
              {evento.titulo}
            </h3>
          )}
          <p className="flex items-center gap-1.5 text-[13px] text-texto-2">
            {virtual ? (
              <MonitorSmartphone aria-hidden className="size-4 shrink-0 text-texto-3" />
            ) : (
              <MapPin aria-hidden className="size-4 shrink-0 text-texto-3" />
            )}
            <span className="truncate">{lugarCorto(evento)}</span>
          </p>
          <p className="text-[13px] text-texto-2 tabular-nums">
            {rangoFechas(evento.fechaInicio, evento.fechaFin)} ·{' '}
            {precio(evento.costo, evento.moneda)}
          </p>
          <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-2">
            <MarcaOrigen evento={evento} />
            <MarcaCierre cierre={evento.inscripcionCierra} />
          </div>
        </div>
      </div>
    </Link>
  );
});
