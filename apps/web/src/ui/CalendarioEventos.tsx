import type { EventoResumen } from '@convoca/compartido';
import { CalendarDays, ChevronLeft, ChevronRight, LayoutGrid } from 'lucide-react';
import { Link } from 'react-router-dom';
import { diaIso, inicioMes, lugarCorto, mesVecino, rangoMes, tituloMes } from '../utils/eventos';
import { fechaLarga, hora, hoyEnLima, isoDeLima } from '../utils/formato';
import { MODALIDADES } from './catalogos';
import { cx } from './cx';
import { Bloque } from './Esqueleto';
import { Vacio } from './Vacio';

/**
 * Calendario de la cartelera, hecho a mano (sin libreria). En pantallas medianas, el mes en
 * una rejilla de lunes a domingo; en el celular, una agenda con solo los dias que tienen algo.
 * Todo en dias de Lima. Un evento de varios dias aparece en cada uno.
 */

const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;
const POR_CELDA = 2;

/** Los eventos de cada dia del mes, por "AAAA-MM-DD". */
function porDia(eventos: EventoResumen[], mes: string): Map<string, EventoResumen[]> {
  const { desde, hasta } = rangoMes(mes);
  const dias = new Map<string, EventoResumen[]>();
  for (const evento of eventos) {
    const primero = isoDeLima(new Date(evento.fechaInicio));
    const ultimo = isoDeLima(new Date(evento.fechaFin));
    const dia = new Date(`${primero > desde ? primero : desde}T12:00:00Z`);
    const tope = ultimo < hasta ? ultimo : hasta;
    while (diaIso(dia) <= tope) {
      const clave = diaIso(dia);
      dias.set(clave, [...(dias.get(clave) ?? []), evento]);
      dia.setUTCDate(dia.getUTCDate() + 1);
    }
  }
  return dias;
}

/** Las semanas del mes, de lunes a domingo; null en los huecos de los bordes. */
function semanas(mes: string): (string | null)[][] {
  const { hasta } = rangoMes(mes);
  const primero = inicioMes(mes);
  const hueco = (primero.getUTCDay() + 6) % 7; // lunes = 0
  const celdas: (string | null)[] = Array.from({ length: hueco }, () => null);
  const dia = new Date(primero);
  while (diaIso(dia) <= hasta) {
    celdas.push(diaIso(dia));
    dia.setUTCDate(dia.getUTCDate() + 1);
  }
  while (celdas.length % 7) celdas.push(null);
  return Array.from({ length: celdas.length / 7 }, (_, i) => celdas.slice(i * 7, i * 7 + 7));
}

function CabeceraMes({ mes, onCambiarMes }: { mes: string; onCambiarMes: (mes: string) => void }) {
  const boton =
    'inline-flex size-11 items-center justify-center rounded-control border border-borde bg-superficie text-texto-2 hover:border-borde-fuerte hover:text-texto se-presiona';
  return (
    <div className="mb-3 flex items-center gap-2">
      <h2 className="flex-1 text-[20px]" aria-live="polite">
        {tituloMes(mes)}
      </h2>
      <button
        type="button"
        className={boton}
        aria-label="Mes anterior"
        onClick={() => {
          onCambiarMes(mesVecino(mes, -1));
        }}
      >
        <ChevronLeft aria-hidden className="size-5" />
      </button>
      <button
        type="button"
        className={boton}
        aria-label="Mes siguiente"
        onClick={() => {
          onCambiarMes(mesVecino(mes, 1));
        }}
      >
        <ChevronRight aria-hidden className="size-5" />
      </button>
    </div>
  );
}

export function CalendarioEventos({
  mes,
  eventos,
  cargando = false,
  onCambiarMes,
  hoy = hoyEnLima(),
}: {
  /** "AAAA-MM" */
  mes: string;
  eventos: EventoResumen[];
  cargando?: boolean;
  onCambiarMes: (mes: string) => void;
  /** Para la galeria y las pruebas; por defecto, hoy en Lima. */
  hoy?: string;
}) {
  const dias = porDia(eventos, mes);
  const conEventos = [...dias.keys()].sort();

  return (
    <section aria-label={`Calendario de ${tituloMes(mes)}`}>
      <CabeceraMes mes={mes} onCambiarMes={onCambiarMes} />

      {/* Mes: desde 768 px. */}
      <div
        role="grid"
        aria-busy={cargando}
        className="hidden overflow-hidden rounded-tarjeta border border-borde bg-superficie md:block"
      >
        <div role="row" className="grid grid-cols-7 border-b border-borde">
          {DIAS_SEMANA.map((d) => (
            <div
              key={d}
              role="columnheader"
              className="px-2 py-2 font-cifra text-[11px] tracking-[0.08em] text-texto-2 uppercase"
            >
              {d}
            </div>
          ))}
        </div>
        {semanas(mes).map((semana, i) => (
          <div
            role="row"
            key={i}
            className="grid grid-cols-7 border-b border-borde last:border-b-0"
          >
            {semana.map((dia, j) => {
              const delDia = dia ? (dias.get(dia) ?? []) : [];
              const esHoy = dia === hoy;
              return (
                <div
                  role="gridcell"
                  key={dia ?? `hueco-${j}`}
                  className={cx(
                    'flex min-h-28 min-w-0 flex-col gap-1 border-r border-borde p-1.5 last:border-r-0',
                    !dia && 'bg-texto/[0.02]',
                  )}
                >
                  {dia && (
                    <span
                      className={cx(
                        'inline-flex size-7 items-center justify-center self-end rounded-full font-cifra text-[12px] tabular-nums',
                        esHoy ? 'bg-acento font-medium text-invertido' : 'text-texto-2',
                      )}
                    >
                      <span aria-hidden>{Number(dia.slice(8))}</span>
                      {/* La fecha entera para el lector de pantalla; a la vista, el numero. */}
                      <span className="sr-only">{fechaLarga(dia)}</span>
                    </span>
                  )}
                  {cargando && dia && j % 3 === i % 2 ? (
                    <Bloque className="h-5 w-full" />
                  ) : (
                    delDia.slice(0, POR_CELDA).map((evento) => (
                      <Link
                        key={evento.id}
                        to={`/eventos/${evento.id}`}
                        title={evento.titulo}
                        className="flex min-w-0 items-center gap-1.5 rounded-chip bg-elevada px-1.5 py-1 text-[12px] leading-tight hover:bg-texto/8"
                      >
                        <span
                          aria-hidden
                          className={cx(
                            'h-3 w-1 shrink-0 rounded-full',
                            MODALIDADES[evento.modalidad].franja,
                          )}
                        />
                        <span className="truncate">{evento.titulo}</span>
                      </Link>
                    ))
                  )}
                  {!cargando && delDia.length > POR_CELDA && (
                    <span className="px-1.5 text-[12px] text-texto-2">
                      +{delDia.length - POR_CELDA} más
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Agenda: en el celular. */}
      <div className="md:hidden" aria-busy={cargando}>
        {cargando ? (
          <div className="flex flex-col gap-3">
            {[0, 1, 2].map((i) => (
              <Bloque key={i} className="h-20 w-full rounded-tarjeta" />
            ))}
          </div>
        ) : conEventos.length === 0 ? (
          <Vacio
            ilustracion="calendario"
            titulo={`No hay eventos en ${tituloMes(mes).toLowerCase()}`}
            className="py-6"
          >
            Prueba con el mes siguiente o mira la lista.
          </Vacio>
        ) : (
          <ol className="flex flex-col gap-4">
            {conEventos.map((dia) => (
              <li key={dia} className="flex flex-col gap-2">
                <h3
                  className={cx(
                    'font-cifra text-[12px] tracking-[0.08em] uppercase',
                    dia === hoy ? 'text-acento' : 'text-texto-2',
                  )}
                >
                  {dia === hoy ? 'Hoy · ' : ''}
                  {fechaLarga(dia)}
                </h3>
                <ul className="flex flex-col gap-2">
                  {(dias.get(dia) ?? []).map((evento) => (
                    <li key={evento.id}>
                      <Link
                        to={`/eventos/${evento.id}`}
                        className="flex min-h-11 items-stretch gap-3 overflow-hidden rounded-tarjeta border border-borde bg-superficie hover:border-borde-fuerte"
                      >
                        <span
                          aria-hidden
                          className={cx('w-1.5 shrink-0', MODALIDADES[evento.modalidad].franja)}
                        />
                        <span className="flex min-w-0 flex-col gap-0.5 py-2.5 pr-3">
                          <span className="line-clamp-2 text-[15px] font-medium">
                            {evento.titulo}
                          </span>
                          <span className="text-[13px] text-texto-2 tabular-nums">
                            {isoDeLima(new Date(evento.fechaInicio)) === dia
                              ? `Empieza ${hora(evento.fechaInicio)}`
                              : 'Sigue en curso'}{' '}
                            · {lugarCorto(evento)}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

export type VistaCartelera = 'lista' | 'calendario';

/** Lista o calendario: dos opciones, con icono y texto. */
export function SelectorVista({
  vista,
  onCambiar,
}: {
  vista: VistaCartelera;
  onCambiar: (vista: VistaCartelera) => void;
}) {
  const opciones = [
    { valor: 'lista', texto: 'Lista', icono: LayoutGrid },
    { valor: 'calendario', texto: 'Calendario', icono: CalendarDays },
  ] as const;
  return (
    <div
      role="radiogroup"
      aria-label="Vista"
      className="inline-flex rounded-control border border-borde bg-superficie p-0.5"
    >
      {opciones.map(({ valor, texto, icono: Icono }) => {
        const activo = vista === valor;
        return (
          <button
            key={valor}
            type="button"
            role="radio"
            aria-checked={activo}
            onClick={() => {
              onCambiar(valor);
            }}
            className={cx(
              'inline-flex min-h-10 items-center gap-1.5 rounded-[6px] px-3 text-[14px] font-medium',
              activo ? 'bg-acento/15 text-acento' : 'text-texto-2 hover:bg-texto/6',
            )}
          >
            <Icono aria-hidden className="size-4" />
            {texto}
          </button>
        );
      })}
    </div>
  );
}
