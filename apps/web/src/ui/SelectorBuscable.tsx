import { Check, Search, X } from 'lucide-react';
import { useId, useState, type KeyboardEvent } from 'react';
import { Bloque } from './Esqueleto';
import { cx } from './cx';

export interface OpcionBuscable {
  id: number;
  titulo: string;
  /** Una linea de contexto: fechas, lugar. */
  detalle?: string;
}

/**
 * Elegir uno entre muchos buscando (combobox): escribes, la pantalla busca en todos (no solo en
 * lo que ya cargo) y eliges con el dedo, el raton o las flechas y Enter. Lo elegido queda como
 * una ficha con «Cambiar». No busca por si mismo: avisa con onBuscar y recibe las opciones.
 */
export function SelectorBuscable({
  id,
  valor,
  opciones,
  busqueda,
  cargando = false,
  placeholder = 'Escribe para buscar',
  vacio = 'No encontramos nada con eso.',
  invalido = false,
  describedBy,
  permiteNinguno = false,
  onBuscar,
  onElegir,
}: {
  id: string;
  valor: OpcionBuscable | null;
  opciones: OpcionBuscable[];
  busqueda: string;
  cargando?: boolean;
  placeholder?: string;
  vacio?: string;
  invalido?: boolean;
  describedBy?: string | undefined;
  /** Se puede quitar lo elegido (un campo opcional). */
  permiteNinguno?: boolean;
  onBuscar: (texto: string) => void;
  onElegir: (opcion: OpcionBuscable | null) => void;
}) {
  const lista = useId();
  const [abierta, setAbierta] = useState(false);
  const [activa, setActiva] = useState(0);
  const [cambiando, setCambiando] = useState(false);

  const elegir = (opcion: OpcionBuscable | null) => {
    onElegir(opcion);
    setAbierta(false);
    setCambiando(false);
    onBuscar('');
  };

  if (valor && !cambiando) {
    return (
      <div
        className={cx(
          'flex min-h-11 items-center gap-3 rounded-control border bg-elevada px-3 py-2',
          invalido ? 'border-rechazado/70' : 'border-borde',
        )}
      >
        <Check aria-hidden className="size-4 shrink-0 text-aprobado" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{valor.titulo}</span>
          {valor.detalle && (
            <span className="block truncate text-[13px] text-texto-2">{valor.detalle}</span>
          )}
        </span>
        {permiteNinguno && (
          <button
            type="button"
            onClick={() => {
              elegir(null);
            }}
            aria-label={`Quitar ${valor.titulo}`}
            className="inline-flex size-11 items-center justify-center rounded-control text-texto-2 hover:bg-texto/6"
          >
            <X aria-hidden className="size-4" />
          </button>
        )}
        <button
          id={id}
          type="button"
          aria-describedby={describedBy}
          onClick={() => {
            setCambiando(true);
            setAbierta(true);
          }}
          className="inline-flex min-h-11 shrink-0 items-center rounded-control border border-borde bg-superficie px-3 text-[14px] font-medium hover:border-borde-fuerte"
        >
          Cambiar
        </button>
      </div>
    );
  }

  const teclas = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setAbierta(true);
      setActiva((i) => Math.min(i + 1, opciones.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiva((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && abierta) {
      const opcion = opciones[activa];
      if (opcion) {
        e.preventDefault();
        elegir(opcion);
      }
    } else if (e.key === 'Escape') {
      setAbierta(false);
      if (valor) setCambiando(false);
    }
  };

  const mostrar = abierta && (busqueda.trim().length > 0 || opciones.length > 0);
  return (
    <div className="relative">
      <Search
        aria-hidden
        className="pointer-events-none absolute top-[22px] left-3 size-[18px] -translate-y-1/2 text-texto-2"
      />
      <input
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-expanded={mostrar}
        aria-controls={lista}
        aria-autocomplete="list"
        aria-activedescendant={mostrar && opciones[activa] ? `${lista}-${activa}` : undefined}
        aria-describedby={describedBy}
        aria-invalid={invalido || undefined}
        value={busqueda}
        placeholder={placeholder}
        onChange={(e) => {
          onBuscar(e.target.value);
          setActiva(0);
          setAbierta(true);
        }}
        onFocus={() => {
          setAbierta(true);
        }}
        onBlur={() => {
          // Deja terminar el clic en una opcion antes de cerrar.
          window.setTimeout(() => {
            setAbierta(false);
          }, 150);
        }}
        onKeyDown={teclas}
        className={cx(
          'min-h-11 w-full rounded-control border bg-elevada py-2 pr-3 pl-10 text-[15px] placeholder:text-texto-3',
          invalido ? 'border-rechazado/70' : 'border-borde-fuerte',
        )}
      />
      {mostrar && (
        <ul
          id={lista}
          role="listbox"
          className="mt-1 flex max-h-72 flex-col overflow-y-auto rounded-control border border-borde-fuerte bg-elevada p-1"
        >
          {cargando && opciones.length === 0 ? (
            <li className="p-2" aria-hidden>
              <Bloque className="h-9 w-full" />
            </li>
          ) : opciones.length === 0 ? (
            <li className="px-3 py-2.5 text-[14px] text-texto-2">{vacio}</li>
          ) : (
            opciones.map((o, i) => (
              <li
                key={o.id}
                id={`${lista}-${i}`}
                role="option"
                aria-selected={i === activa}
                onMouseDown={(e) => {
                  e.preventDefault();
                }}
                onClick={() => {
                  elegir(o);
                }}
                onMouseEnter={() => {
                  setActiva(i);
                }}
                className={cx(
                  'flex min-h-11 cursor-pointer flex-col justify-center rounded-control px-3 py-1.5',
                  i === activa && 'bg-texto/8',
                )}
              >
                <span className="text-[14px] font-medium">{o.titulo}</span>
                {o.detalle && <span className="text-[13px] text-texto-2">{o.detalle}</span>}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
