/** Clases compartidas de controles y botones (fuera de los componentes, por fast refresh). */
import { cx } from './cx';

/**
 * principal: la accion principal de la pantalla (el unico uso del acento).
 * secundario: borde visible, fondo papel. fantasma: solo texto.
 * aprobar / observar / rechazar: las tres decisiones de la bandeja (color de su estado).
 */
export type VarianteBoton =
  'principal' | 'secundario' | 'fantasma' | 'aprobar' | 'observar' | 'rechazar';

const VARIANTES: Record<VarianteBoton, string> = {
  principal:
    'bg-acento text-papel border-acento hover:bg-acento-hondo hover:border-acento-hondo disabled:bg-tinta/30 disabled:border-transparent',
  secundario: 'bg-papel text-tinta border-tinta/15 hover:border-tinta/40 disabled:text-tinta/40',
  fantasma: 'bg-transparent text-tinta border-transparent hover:bg-tinta/6 disabled:text-tinta/40',
  aprobar: 'bg-aprobado text-papel border-aprobado hover:brightness-95 disabled:opacity-50',
  observar: 'bg-papel text-observado border-observado/60 hover:bg-observado/8 disabled:opacity-50',
  rechazar: 'bg-papel text-rechazado border-rechazado/60 hover:bg-rechazado/8 disabled:opacity-50',
};

export function clasesBoton({
  variante = 'secundario',
  ancho = false,
  soloIcono = false,
}: {
  variante?: VarianteBoton;
  ancho?: boolean;
  soloIcono?: boolean;
}): string {
  return cx(
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-control border font-medium',
    'transition-[background-color,border-color,color] duration-150 ease-out',
    'disabled:cursor-not-allowed select-none',
    soloIcono ? 'min-w-11 px-0' : 'px-4',
    ancho && 'w-full',
    VARIANTES[variante],
  );
}

export const clasesControl = (conError: boolean) =>
  cx(
    'block min-h-11 w-full rounded-control border bg-papel px-3 text-[15px] text-tinta',
    'placeholder:text-tinta/45 transition-[border-color,box-shadow] duration-150 ease-out',
    'focus:outline-none focus:ring-2 focus:ring-offset-0',
    'disabled:cursor-not-allowed disabled:bg-tinta/4 disabled:text-tinta/50',
    conError
      ? 'border-rechazado/70 focus:border-rechazado focus:ring-rechazado/20'
      : 'border-tinta/15 hover:border-tinta/35 focus:border-tinta/60 focus:ring-tinta/10',
  );
