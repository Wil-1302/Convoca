import type { EventoResumen } from '@convoca/compartido';
import { ArrowRight, CalendarDays, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { lugarCorto } from '../utils/eventos';
import { fechaLarga, rangoFechas } from '../utils/formato';
import { MODALIDADES, TIPOS_EVENTO } from './catalogos';
import { Bloque } from './Esqueleto';
import { MarcaCierre } from './MarcaCierre';
import { PortadaEvento } from './PortadaEvento';
import { MarcaOrigen } from './TarjetaEvento';

/**
 * El destacado de la cartelera: el evento verificado que antes cierra su inscripcion, con la
 * portada grande. Lo primero que se ve al abrir el enlace desde un grupo: que es, cuando es y
 * hasta cuando hay inscripcion.
 */
export function EventoDestacado({ evento }: { evento: EventoResumen }) {
  return (
    <Link
      to={`/eventos/${evento.id}`}
      aria-label={`Destacado: ${evento.titulo}`}
      className="group se-eleva grid overflow-hidden rounded-tarjeta border border-borde bg-superficie hover:border-borde-fuerte md:grid-cols-[1.35fr_1fr]"
    >
      <PortadaEvento
        evento={evento}
        prioridad
        rotulo={false}
        className="md:aspect-auto md:h-full md:min-h-full"
      />
      <div className="flex flex-col gap-3 p-4 sm:p-6">
        <p className="font-cifra text-[11px] tracking-[0.08em] text-acento uppercase">
          Cierra pronto · {TIPOS_EVENTO[evento.tipo]}
        </p>
        <h2 className="text-[24px] leading-tight sm:text-[28px]">{evento.titulo}</h2>
        <p className="text-[14px] text-texto-2">{evento.organizador}</p>
        <dl className="flex flex-col gap-2 text-[14px]">
          <div className="flex items-center gap-2">
            <dt>
              <CalendarDays aria-hidden className="size-4 text-texto-3" />
              <span className="sr-only">Fechas</span>
            </dt>
            <dd className="tabular-nums">{rangoFechas(evento.fechaInicio, evento.fechaFin)}</dd>
          </div>
          <div className="flex items-center gap-2">
            <dt>
              <MapPin aria-hidden className="size-4 text-texto-3" />
              <span className="sr-only">Lugar</span>
            </dt>
            <dd>
              {lugarCorto(evento)} · {MODALIDADES[evento.modalidad].texto}
            </dd>
          </div>
        </dl>
        {evento.inscripcionCierra && (
          <p className="text-[14px] text-texto-2">
            Inscripciones hasta el{' '}
            <span className="font-medium text-texto tabular-nums">
              {fechaLarga(evento.inscripcionCierra)}
            </span>
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 pt-1">
          <MarcaCierre cierre={evento.inscripcionCierra} />
          <MarcaOrigen evento={evento} />
          <span className="ml-auto inline-flex min-h-11 items-center gap-1.5 text-[14px] font-medium text-acento">
            Ver evento
            <ArrowRight
              aria-hidden
              className="size-4 transition-transform duration-150 group-hover:translate-x-0.5"
            />
          </span>
        </div>
      </div>
    </Link>
  );
}

export function EsqueletoEventoDestacado() {
  return (
    <div className="grid overflow-hidden rounded-tarjeta border border-borde bg-superficie md:grid-cols-[1.35fr_1fr]">
      <Bloque className="aspect-[1200/630] w-full rounded-none" />
      <div className="flex flex-col gap-3 p-4 sm:p-6">
        <Bloque className="h-3 w-32" />
        <Bloque className="h-7 w-full" />
        <Bloque className="h-4 w-40" />
        <Bloque className="h-4 w-52" />
        <Bloque className="h-4 w-44" />
      </div>
    </div>
  );
}
