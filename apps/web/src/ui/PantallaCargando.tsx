import { Bloque, Cargando } from './Esqueleto';
import { cx } from './cx';

/**
 * Mientras llega el JavaScript de una pantalla (o se recupera la sesion): el esqueleto de un
 * encabezado y dos tarjetas, nunca un spinner. `completa` ocupa toda la ventana (fuera del
 * marco: el arranque, el registro, la galeria).
 */
export function PantallaCargando({ completa = false }: { completa?: boolean }) {
  return (
    <Cargando etiqueta="Cargando la pantalla">
      <div className={cx('flex flex-col gap-4', completa && 'min-h-dvh bg-fondo p-4 md:p-8')}>
        <Bloque className="h-8 w-40" />
        <Bloque className="h-5 w-2/3 max-w-md" />
        <Bloque className="h-28 w-full max-w-3xl rounded-tarjeta" />
        <Bloque className="h-28 w-full max-w-3xl rounded-tarjeta" />
      </div>
    </Cargando>
  );
}
