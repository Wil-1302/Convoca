import { Plus, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCartelera } from '../api/consultas';
import type { FiltrosCartelera } from '../api/endpoints';
import { Boton, BotonEnlace } from '../ui/Boton';
import { Selector } from '../ui/Campos';
import { Cascada, ElementoCascada } from '../ui/Cascada';
import { MODALIDADES } from '../ui/catalogos';
import { cx } from '../ui/cx';
import { Encabezado } from '../ui/Encabezado';
import { Cargando, EsqueletoTarjetaEvento } from '../ui/Esqueleto';
import { MensajeError } from '../ui/MensajeError';
import { TarjetaEvento } from '../ui/TarjetaEvento';
import { Vacio } from '../ui/Vacio';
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
 * Cartelera: eventos verificados (publicados en Convoca o importados), con busqueda y
 * filtros por modalidad, tema y fecha. Los filtros viven en la URL: atras los conserva.
 */
export function Cartelera() {
  const [parametros, setParametros] = useSearchParams();
  const q = parametros.get('q') ?? '';
  const modalidad = parametros.get('modalidad') ?? '';
  const etiqueta = parametros.get('tema') ?? '';
  const cuando = (parametros.get('cuando') ?? '') as Cuando | '';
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
    return {
      q: q || undefined,
      modalidad: modalidad || undefined,
      etiqueta: etiqueta || undefined,
      desde: hoy,
      hasta: cuando ? sumarDias(hoy, CUANDO[cuando].dias) : undefined,
    };
  }, [q, modalidad, etiqueta, cuando]);

  const consulta = useCartelera(filtros);
  // Los temas salen de los eventos vigentes sin filtrar (la misma consulta que la cartelera
  // sin filtros, asi que suele estar ya en cache).
  const sinFiltros = useCartelera({ desde: filtros.desde });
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
  const hayFiltros = Boolean(q || modalidad || etiqueta || cuando);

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
    setParametros({}, { replace: true });
  }

  return (
    <>
      <Encabezado
        titulo="Cartelera"
        bajada="Hackatones, congresos y convocatorias para la escuela."
        accion={
          <BotonEnlace to="/eventos/nuevo" icono={Plus}>
            Publicar un evento
          </BotonEnlace>
        }
      />

      <section aria-label="Filtros" className="mb-6 flex flex-col gap-3">
        <div className="relative">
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

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div
            role="radiogroup"
            aria-label="Modalidad"
            className="flex overflow-x-auto rounded-control border border-borde bg-superficie p-0.5"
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
                    'min-h-10 flex-1 rounded-[6px] px-3 text-[14px] font-medium whitespace-nowrap transition-colors duration-150',
                    activo ? 'bg-texto text-invertido' : 'text-texto-2 hover:bg-texto/5',
                  )}
                >
                  {valor ? MODALIDADES[valor].texto : 'Todas'}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex">
            <Selector
              aria-label="Tema"
              value={etiqueta}
              onChange={(e) => {
                cambiar({ tema: e.target.value });
              }}
              className="sm:w-52"
            >
              <option value="">Todos los temas</option>
              {temas.map((tema) => (
                <option key={tema} value={tema}>
                  {nombreEtiqueta(tema)}
                </option>
              ))}
            </Selector>
            <Selector
              aria-label="Cuándo"
              value={cuando}
              onChange={(e) => {
                cambiar({ cuando: e.target.value });
              }}
              className="sm:w-48"
            >
              <option value="">Cualquier fecha</option>
              {Object.entries(CUANDO).map(([valor, { texto: nombre }]) => (
                <option key={valor} value={valor}>
                  {nombre}
                </option>
              ))}
            </Selector>
          </div>
          {hayFiltros && (
            <Boton variante="fantasma" icono={X} onClick={limpiar} className="sm:ml-auto">
              Quitar filtros
            </Boton>
          )}
        </div>
      </section>

      {consulta.isPending ? (
        <Cargando etiqueta="Cargando la cartelera">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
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
            ilustracion="lupa"
            titulo="No hay eventos con esos filtros"
            accion={<Boton onClick={limpiar}>Quitar filtros</Boton>}
          >
            Prueba con otra modalidad, otro tema o una fecha más amplia.
          </Vacio>
        ) : (
          <Vacio
            ilustracion="calendario"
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
              'grid grid-cols-1 gap-3 lg:grid-cols-2',
              consulta.isPlaceholderData && 'opacity-60',
            )}
          >
            {eventos.map((evento) => (
              <ElementoCascada key={evento.id}>
                <TarjetaEvento evento={evento} />
              </ElementoCascada>
            ))}
          </Cascada>
          {consulta.hasNextPage && (
            <div className="mt-6 flex justify-center">
              <Boton
                onClick={() => void consulta.fetchNextPage()}
                disabled={consulta.isFetchingNextPage}
              >
                {consulta.isFetchingNextPage ? 'Cargando más…' : 'Ver más eventos'}
              </Boton>
            </div>
          )}
        </>
      )}
    </>
  );
}
