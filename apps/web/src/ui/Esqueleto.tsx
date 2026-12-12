import type { ReactNode } from 'react';
import { cx } from './cx';

/** Bloque gris que late mientras carga. Nunca spinners. */
export function Bloque({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cx('block animate-esqueleto rounded-chip bg-texto/8', className)}
    />
  );
}

/** Envuelve esqueletos: anuncia la carga a los lectores de pantalla. */
export function Cargando({
  children,
  etiqueta = 'Cargando',
}: {
  children: ReactNode;
  etiqueta?: string;
}) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{etiqueta}…</span>
      {children}
    </div>
  );
}

export function EsqueletoTarjetaEvento() {
  return (
    <div className="flex flex-col overflow-hidden rounded-tarjeta border border-borde bg-superficie">
      {/* La misma caja que la portada: al llegar los eventos nada salta. */}
      <Bloque className="aspect-[1200/630] w-full rounded-none" />
      <div className="flex flex-1 gap-3 p-3 sm:p-4">
        <div className="flex w-12 flex-col items-center gap-2 border-r border-borde pr-3">
          <Bloque className="h-7 w-8" />
          <Bloque className="h-3 w-7" />
        </div>
        <div className="flex flex-1 flex-col gap-2">
          <Bloque className="h-3 w-28" />
          <Bloque className="h-5 w-full" />
          <Bloque className="h-3 w-40" />
          <Bloque className="h-3 w-32" />
          <Bloque className="mt-2 h-4 w-44" />
        </div>
      </div>
    </div>
  );
}

export function EsqueletoFila() {
  return (
    <div className="flex items-center gap-3 rounded-tarjeta border border-borde bg-superficie p-3">
      <div className="flex flex-1 flex-col gap-2">
        <Bloque className="h-3 w-32" />
        <Bloque className="h-5 w-3/4" />
        <Bloque className="h-3 w-40" />
      </div>
      <Bloque className="h-7 w-24" />
    </div>
  );
}

export function EsqueletoDetalle() {
  return (
    <div className="flex flex-col gap-4">
      <Bloque className="h-3 w-32" />
      <Bloque className="h-8 w-4/5" />
      <Bloque className="h-4 w-56" />
      <div className="mt-2 flex flex-col gap-2 rounded-tarjeta border border-borde bg-superficie p-4">
        <Bloque className="h-4 w-full" />
        <Bloque className="h-4 w-11/12" />
        <Bloque className="h-4 w-2/3" />
      </div>
      <div className="flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-3">
            <Bloque className="size-7 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Bloque className="h-4 w-40" />
              <Bloque className="h-3 w-28" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
