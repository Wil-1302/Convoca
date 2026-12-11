import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cx } from '../cx';

/** Etiqueta corta del mando: mayusculas, 11-12 px, tinta al 60 %. */
export function Etiqueta({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2
      id={id}
      className="font-sans text-[12px] font-semibold tracking-[0.08em] text-tinta/65 uppercase"
    >
      {children}
    </h2>
  );
}

/**
 * Una pieza del tablero: etiqueta, contenido (cifra o grafico), una frase que diga que
 * significa y, si aplica, un enlace a la cara de tramite. Panel translucido sobre la
 * reticula (sin desenfoque: nada de glassmorphism).
 */
export function Pieza({
  etiqueta,
  id,
  children,
  frase,
  enlace,
  accesorio,
  className,
}: {
  etiqueta: string;
  id: string;
  children: ReactNode;
  frase?: ReactNode;
  enlace?: { a: string; texto: string };
  accesorio?: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cx(
        'flex h-full flex-col gap-4 rounded-tarjeta border border-tinta/10 bg-papel/70 p-4 sm:p-5',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <Etiqueta id={id}>{etiqueta}</Etiqueta>
        {accesorio}
      </div>
      <div className="flex-1">{children}</div>
      {(frase || enlace) && (
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-t border-tinta/8 pt-3">
          {frase && <p className="text-[13px] text-tinta/70">{frase}</p>}
          {enlace && (
            <Link
              to={enlace.a}
              className="group inline-flex min-h-11 items-center gap-1.5 text-[13px] font-medium text-tinta/85 hover:text-tinta"
            >
              {enlace.texto}
              <ArrowRight
                aria-hidden
                className="size-4 transition-transform duration-150 ease-out group-hover:translate-x-0.5"
              />
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
