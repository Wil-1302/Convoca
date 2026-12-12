import type { ListadoPadron } from '@convoca/compartido';
import { cx } from './cx';

/**
 * Cuantos estudiantes hay por año de ingreso, con cuantos ya crearon su cuenta. Cada año es
 * un boton que filtra la lista (se vuelve a pulsar para quitar el filtro).
 */
export function ContadoresAnio({
  porAnio,
  elegido,
  onElegir,
}: {
  porAnio: ListadoPadron['porAnio'];
  elegido?: number | undefined;
  onElegir: (anio: number | undefined) => void;
}) {
  return (
    <ul
      aria-label="Estudiantes por año de ingreso"
      className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]"
    >
      {porAnio.map(({ anio, pendientes, registrados, retirados }) => {
        const activo = elegido === anio;
        const total = pendientes + registrados;
        return (
          <li key={anio} className="shrink-0">
            <button
              type="button"
              aria-pressed={activo}
              onClick={() => {
                onElegir(activo ? undefined : anio);
              }}
              className={cx(
                'se-presiona flex min-h-11 min-w-28 flex-col items-start gap-0.5 rounded-tarjeta border px-3 py-2 text-left',
                activo
                  ? 'border-acento bg-acento/12'
                  : 'border-borde bg-superficie hover:border-borde-fuerte',
              )}
            >
              <span className="font-cifra text-[11px] tracking-[0.08em] text-texto-2">{anio}</span>
              <span className="font-cifra text-[24px] leading-none tabular-nums">{total}</span>
              <span className="text-[12px] text-texto-2">
                {registrados} con cuenta
                {retirados > 0 && ` · ${retirados} retirado${retirados === 1 ? '' : 's'}`}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
