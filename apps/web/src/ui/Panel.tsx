import type { ReactNode } from 'react';
import { cx } from './cx';

/** Una seccion de pantalla en tarjeta: titulo, una accion opcional a su derecha y contenido. */
export function Panel({
  titulo,
  accion,
  children,
  className,
  id,
}: {
  titulo: ReactNode;
  accion?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cx('rounded-tarjeta border border-borde bg-superficie p-4 sm:p-5', className)}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={id} className="text-[18px]">
          {titulo}
        </h2>
        {accion}
      </div>
      {children}
    </section>
  );
}
