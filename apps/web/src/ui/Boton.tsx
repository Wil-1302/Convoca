import type { LucideIcon } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { clasesBoton, type VarianteBoton } from './clases';
import { cx } from './cx';

interface Comunes {
  variante?: VarianteBoton;
  icono?: LucideIcon;
  /** Icono a la derecha del texto (p. ej. una flecha). */
  iconoFinal?: LucideIcon;
  /** Ocupa todo el ancho (formularios en movil). */
  ancho?: boolean;
  children?: ReactNode;
}

export function Boton({
  variante,
  icono: Icono,
  iconoFinal: IconoFinal,
  ancho,
  children,
  className,
  type = 'button',
  ...resto
}: Comunes & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={cx(clasesBoton({ variante, ancho, soloIcono: !children }), className)}
      {...resto}
    >
      {Icono && <Icono aria-hidden className="size-[18px] shrink-0" strokeWidth={2} />}
      {children}
      {IconoFinal && <IconoFinal aria-hidden className="size-[18px] shrink-0" strokeWidth={2} />}
    </button>
  );
}

export function BotonEnlace({
  variante,
  icono: Icono,
  iconoFinal: IconoFinal,
  ancho,
  children,
  className,
  ...resto
}: Comunes & LinkProps) {
  return (
    <Link className={cx(clasesBoton({ variante, ancho }), className)} {...resto}>
      {Icono && <Icono aria-hidden className="size-[18px] shrink-0" strokeWidth={2} />}
      {children}
      {IconoFinal && <IconoFinal aria-hidden className="size-[18px] shrink-0" strokeWidth={2} />}
    </Link>
  );
}
