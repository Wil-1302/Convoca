import type { ReactNode } from 'react';
import { cx } from './cx';
import { Dibujo, type Ilustracion } from './Ilustracion';

/**
 * Estado vacio: una ilustracion del juego de Convoca (ui/Ilustracion.tsx), una frase y una
 * accion. La ilustracion va en tinta con un solo acento; nunca relleno de color.
 */
export function Vacio({
  ilustracion,
  titulo,
  children,
  accion,
  className,
}: {
  ilustracion: Ilustracion;
  titulo: string;
  children?: ReactNode;
  accion?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cx(
        'flex flex-col items-center gap-3 rounded-tarjeta border border-dashed border-borde-fuerte px-6 py-9 text-center',
        className,
      )}
    >
      <Dibujo nombre={ilustracion} className="h-24 w-28 text-texto-2" />
      <div className="flex max-w-sm flex-col gap-1">
        <h3 className="text-[17px]">{titulo}</h3>
        {children && <p className="text-[14px] text-texto-2">{children}</p>}
      </div>
      {accion && <div className="mt-1">{accion}</div>}
    </div>
  );
}
