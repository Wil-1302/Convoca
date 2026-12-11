import type { ReactNode } from 'react';
import { cx } from './cx';

/** Una seccion de pantalla en tarjeta: titulo y contenido. */
export function Panel({
  titulo,
  children,
  className,
  id,
}: {
  titulo: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cx('rounded-tarjeta border border-borde bg-superficie p-4 sm:p-5', className)}
    >
      <h2 id={id} className="mb-3 text-[19px]">
        {titulo}
      </h2>
      {children}
    </section>
  );
}
