import { TipoEvento } from '@convoca/compartido';
import { Plus, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCartelera, useEventoDestacado } from '../api/consultas';
import type { FiltrosCartelera } from '../api/endpoints';
import { Boton, BotonEnlace } from '../ui/Boton';
import { CalendarioEventos, SelectorVista, type VistaCartelera } from '../ui/CalendarioEventos';
import { Selector } from '../ui/Campos';
import { Cascada, ElementoCascada } from '../ui/Cascada';
import { MODALIDADES, TIPOS_EVENTO } from '../ui/catalogos';
import { cx } from '../ui/cx';
import { Encabezado } from '../ui/Encabezado';
import { Cargando, EsqueletoTarjetaEvento } from '../ui/Esqueleto';
import { EsqueletoEventoDestacado, EventoDestacado } from '../ui/EventoDestacado';
import { MensajeError } from '../ui/MensajeError';
import { TarjetaEvento } from '../ui/TarjetaEvento';
import { Vacio } from '../ui/Vacio';
import { rangoMes } from '../utils/eventos';
import { hoyEnLima } from '../utils/formato';

/** Rangos de fecha del filtro "Cuando", en dias de Lima. */
const CUANDO = {
  pronto: { texto: 'Próximos 30 días', dias: 30 },
  trimestre: { texto: 'Próximos 3 meses', dias: 90 },
} as const;
type Cuando = keyof typeof CUANDO;

function sumarDias(dia: string, dias: number): string {
  const fecha = new Date(`${dia}T12:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

/** Las etiquetas se guardan normalizadas ("desarrollo de software"): solo se capitaliza. */
const nombreEtiqueta = (e: string): string => e.charAt(0).toUpperCase() + e.slice(1);

/**
 * Carga la pagina siguiente cuando el final de la lista se acerca (300 px antes). El boton
 * "Ver más eventos" sigue ahi para teclado y lectores de pantalla.
 */
function useCargarAlLlegar(activo: boolean, cargar: () => void) {
  const centinela = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const elemento = centinela.current;
    if (!activo || !elemento || typeof IntersectionObserver === 'undefined') return;
    const observador = new IntersectionObserver(
      ([entrada]) => {
        if (entrada?.isIntersecting) cargar();
      },
      { rootMargin: '300px' },
    );
    observador.observe(elemento);
    return () => {
      observador.disconnect();
    };
  }, [activo, cargar]);
  return centinela;
}

/**
 * Cartelera: eventos verificados (publicados en Convoca o importados). Arriba el que antes
 * cierra su inscripcion; debajo, la lista (que se carga sola al bajar) o el calendario del
 * mes. Busqueda y filtros por tipo, modalidad, tema y fecha. Todo vive en la URL: un enlace
 * compartido abre la misma vista, y atras la conserva.
 */
export function Cartelera() {
  const [parametros, setParametros] = useSearchParams();
  const q = parametros.get('q') ?? '';
  const tipo = parametros.get('tipo') ?? '';
  const modalidad = parametros.get('modalidad') ?? '';
  const etiqueta = parametros.get('tema') ?? '';
  const cuando = (parametros.get('cuando') ?? '') as Cuando | '';
  const vista: VistaCartelera = parametros.get('vista') === 'calendario' ? 'calendario' : 'lista';
  const mesUrl = parametros.get('mes') ?? '';
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(mesUrl) ? mesUrl : hoyEnLima().slice(0, 7);
  const [texto, setTexto] = useState(q);

  // Busca mientras escribes, sin una peticion por tecla.
  useEffect(() => {
    const espera = setTimeout(() => {
      if (texto.trim() !== q) cambiar({ q: texto.trim() });
    }, 300);
    return () => {
      clearTimeout(espera);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texto]);

  const filtros = useMemo<FiltrosCartelera>(() => {
    const hoy = hoyEnLima();
    const comunes = {
      q: q || undefined,
      tipo: tipo || undefined,
      modalidad: modalidad || undefined,
      etiqueta: etiqueta || undefined,
    };
    // En el calendario manda el mes; en la lista, desde hoy y el filtro "Cuándo".
    if (vista === 'calendario') return { ...comunes, ...rangoMes(mes), limite: 100 };
    return {
      ...comunes,
      desde: hoy,
      hasta: cuando ? sumarDias(hoy, CUANDO[cuando].dias) : undefined,
    };
  }, [q, tipo, modalidad, etiqueta, cuando, vista, mes]);

  const consulta = useCartelera(filtros);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = consulta;
  const cargarMas = useMemo(
    () => () => {
      if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
    },
    [hasNextPage, isFetchingNextPage, fetchNextPage],
  );
  const centinela = useCargarAlLlegar(vista === 'lista' && hasNextPage, cargarMas);
  // El calendario necesita el mes entero.
  useEffect(() => {
    if (vista === 'calendario') cargarMas();
  }, [vista, cargarMas]);
  // Los temas salen de los eventos vigentes sin filtrar (la misma consulta que la cartelera
  // sin filtros, asi que suele estar ya en cache).
  const sinFiltros = useCartelera({ desde: hoyEnLima() });
  const temas = useMemo(
    () =>
      [
        ...new Set(
          (sinFiltros.data?.pages ?? []).flatMap((p) => p.eventos.flatMap((e) => e.etiquetas)),
        ),
      ].sort(),
    [sinFiltros.data],
  );
  const eventos = consulta.data?.pages.flatMap((p) => p.eventos) ?? [];
  const hayFiltros = Boolean(q || tipo || modalidad || etiqueta || (cuando && vista === 'lista'));
  const destacado = useEventoDestacado();
  const conDestacado = vista === 'lista' && !hayFiltros;

  function cambiar(cambios: Record<string, string>) {
    setParametros(
      (actuales) => {
        const nuevos = new URLSearchParams(actuales);
        for (const [clave, valor] of Object.entries(cambios)) {
          if (valor) nuevos.set(clave, valor);
          else nuevos.delete(clave);
        }
        return nuevos;
      },
      { replace: true },
    );
  }

  function limpiar() {
    setTexto('');
    // La vista y el mes no son filtros: se quedan.
    cambiar({ q: '', tipo: '', modalidad: '', tema: '', cuando: '' });
  }

  return (
    <>
      <Encabezado
        titulo="Cartelera"
        bajada="Hackatones, congresos y concursos para la escuela."
        accion={
          <BotonEnlace to="/eventos/nuevo" icono={Plus}>
            Publicar un evento
          </BotonEnlace>
        }
      />

      {conDestacado && (
        <div className="mb-8">
          {destacado.isPending ? (
            <EsqueletoEventoDestacado />
          ) : destacado.data ? (
            <EventoDestacado evento={destacado.data} />
          ) : null}
        </div>
      )}

      <section aria-label="Filtros" className="mb-6 flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-texto-2"
            />
            <input
              type="search"
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value);
              }}
              placeholder="Busca por nombre, organizador o tema"
              aria-label="Buscar eventos"
              className="block min-h-11 w-full rounded-control border border-borde bg-superficie pr-3 pl-10 placeholder:text-texto-3 hover:border-borde-fuerte focus:border-texto/60 focus:ring-2 focus:ring-texto/10 focus:outline-none"
            />
          </div>
          <SelectorVista
            vista={vista}
            onCambiar={(nueva) => {
              cambiar({ vista: nueva === 'lista' ? '' : nueva });
            }}
          />
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div
            role="radiogroup"
            aria-label="Modalidad"
            className="flex shrink-0 overflow-x-auto rounded-control border border-borde bg-superficie p-0.5"
          >
            {(['', 'PRESENCIAL', 'VIRTUAL', 'HIBRIDO'] as const).map((valor) => {
              const activo = modalidad === valor;
              return (
                <button
                  key={valor || 'todas'}
                  type="button"
                  role="radio"
                  aria-checked={activo}
                  onClick={() => {
                    cambiar({ modalidad: valor });
                  }}
                  className={cx(
                    'min-h-10 flex-1 rounded-chip px-3 text-[14px] font-medium whitespace-nowrap',
                    activo ? 'bg-texto text-invertido' : 'text-texto-2 hover:bg-texto/5',
                  )}
                >
                  {valor ? MODALIDADES[valor].texto : 'Todas'}
                </button>
              );
            })}
          </div>
          <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-3">
            <Selector
              aria-label="Tipo"
              value={tipo}
              onChange={(e) => {
                cambiar({ tipo: e.target.value });
              }}
              compacto
              claseCaja="min-w-0"
            >
              <option value="">Todos los tipos</option>
              {Object.values(TipoEvento).map((t) => (
                <option key={t} value={t}>
                  {TIPOS_EVENTO[t]}
                </option>
              ))}
            </Selector>
            <Selector
              aria-label="Tema"
              value={etiqueta}
              onChange={(e) => {
                cambiar({ tema: e.target.value });
              }}
              compacto
              claseCaja="min-w-0"
            >
              <option value="">Todos los temas</option>
              {temas.map((tema) => (
                <option key={tema} value={tema}>
                  {nombreEtiqueta(tema)}
                </option>
              ))}
            </Selector>
            {vista === 'lista' && (
              <Selector
                aria-label="Cuándo"
                value={cuando}
                onChange={(e) => {
                  cambiar({ cuando: e.target.value });
                }}
                compacto
                claseCaja="col-span-2 min-w-0 sm:col-span-1"
              >
                <option value="">Cualquier fecha</option>
                {Object.entries(CUANDO).map(([valor, { texto: nombre }]) => (
                  <option key={valor} value={valor}>
                    {nombre}
                  </option>
                ))}
              </Selector>
            )}
          </div>
          {hayFiltros && (
            <Boton variante="fantasma" icono={X} onClick={limpiar} className="sm:ml-auto">
              Quitar filtros
            </Boton>
          )}
        </div>
      </section>

      {vista === 'calendario' ? (
        consulta.isError ? (
          <MensajeError
            error={consulta.error}
            titulo="No pudimos cargar el calendario"
            onReintentar={() => void consulta.refetch()}
          />
        ) : (
          <CalendarioEventos
            mes={mes}
            eventos={eventos}
            cargando={consulta.isPending || consulta.isPlaceholderData}
            onCambiarMes={(nuevo) => {
              cambiar({ mes: nuevo });
            }}
          />
        )
      ) : consulta.isPending ? (
        <Cargando etiqueta="Cargando la cartelera">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <EsqueletoTarjetaEvento key={i} />
            ))}
          </div>
        </Cargando>
      ) : consulta.isError ? (
        <MensajeError
          error={consulta.error}
          titulo="No pudimos cargar la cartelera"
          onReintentar={() => void consulta.refetch()}
        />
      ) : eventos.length === 0 ? (
        hayFiltros ? (
          <Vacio
            ilustracion="busqueda"
            titulo="No hay eventos con esos filtros"
            accion={<Boton onClick={limpiar}>Quitar filtros</Boton>}
          >
            Prueba con otro tipo, otra modalidad, otro tema o una fecha más amplia.
          </Vacio>
        ) : (
          <Vacio
            ilustracion="cartelera"
            titulo="Todavía no hay eventos publicados"
            accion={
              <BotonEnlace to="/eventos/nuevo" icono={Plus}>
                Publicar un evento
              </BotonEnlace>
            }
          >
            ¿Conoces una hackatón o un congreso? Publícalo y dirección lo verificará.
          </Vacio>
        )
      ) : (
        <>
          <p className="mb-3 text-[14px] text-texto-2" aria-live="polite">
            {eventos.length === 1 ? '1 evento' : `${eventos.length} eventos`}
            {consulta.hasNextPage ? ' por ahora' : ''}
          </p>
          <Cascada
            key={JSON.stringify(filtros)}
            className={cx(
              'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3',
              consulta.isPlaceholderData && 'opacity-60',
            )}
          >
            {eventos.map((evento) => (
              <ElementoCascada key={evento.id} className="min-w-0">
                <TarjetaEvento evento={evento} />
              </ElementoCascada>
            ))}
          </Cascada>
          {consulta.isFetchingNextPage && (
            <Cargando etiqueta="Cargando más eventos">
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2].map((i) => (
                  <EsqueletoTarjetaEvento key={i} />
                ))}
              </div>
            </Cargando>
          )}
          {consulta.hasNextPage && (
            <div ref={centinela} className="mt-6 flex justify-center">
              <Boton onClick={cargarMas} disabled={consulta.isFetchingNextPage}>
                Ver más eventos
              </Boton>
            </div>
          )}
        </>
      )}
    </>
  );
}
