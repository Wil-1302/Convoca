import type { ReactNode } from 'react';
import { Fondo } from '../layout/Fondo';
import { cx } from './cx';
import { Dibujo, type Ilustracion } from './Ilustracion';

/**
 * Una pagina entera que avisa algo en vez de mostrar una pantalla: la 404, el error general y
 * la pantalla que no se pudo bajar. Misma voz que los estados vacios: ilustracion, un rotulo
 * tecnico en monoespaciada («404 · SIN CAMINO»), un titulo corto, una frase y que hacer.
 * `completa`: fuera del marco (con su propio fondo y a pantalla completa).
 */
export function PaginaAviso({
  ilustracion,
  rotulo,
  titulo,
  children,
  acciones,
  completa = false,
}: {
  ilustracion: Ilustracion;
  rotulo: string;
  titulo: string;
  children: ReactNode;
  acciones: ReactNode;
  completa?: boolean;
}) {
  return (
    <div
      className={cx(
        'flex flex-col items-center justify-center px-4 py-10 text-center',
        completa && 'relative min-h-dvh',
      )}
    >
      {completa && <Fondo />}
      <Dibujo nombre={ilustracion} className="h-36 w-40 text-texto-2 sm:h-44 sm:w-48" />
      <p className="mt-4 font-cifra text-[12px] tracking-[0.08em] text-texto-2 uppercase">
        {rotulo}
      </p>
      <h1 className="mt-2 max-w-md text-[28px] sm:text-[32px]">{titulo}</h1>
      <p className="mt-2 max-w-md text-texto-2">{children}</p>
      <div className="mt-6 flex w-full max-w-xs flex-col gap-2 sm:max-w-none sm:flex-row sm:justify-center">
        {acciones}
      </div>
    </div>
  );
}
