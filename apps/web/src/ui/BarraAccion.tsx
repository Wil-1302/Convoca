import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from './cx';

/**
 * La accion principal de un formulario largo. En el movil va en una barra fija abajo (capa
 * flotante, sobre la navegacion inferior), al alcance del pulgar; en escritorio, al pie del
 * formulario. Va en un portal: dentro de la pantalla, el transform de su entrada haria que
 * `fixed` se midiera desde ella y no desde la ventana. Deja su hueco para no tapar nada.
 *
 * `fija={false}` la muestra en su lugar tambien en el movil (la galeria). `soloMovil`, solo
 * la barra del movil.
 */
export function BarraAccion({
  children,
  detalle,
  fija = true,
  soloMovil = false,
  extendida = false,
}: {
  /** Los botones: el principal a la derecha. */
  children: ReactNode;
  /** Una linea de estado a la izquierda (el guardado, un resumen). */
  detalle?: ReactNode;
  fija?: boolean;
  /** En escritorio la accion ya esta en otro lugar (p. ej. un panel lateral): solo la barra. */
  soloMovil?: boolean;
  /** Los botones ocupan todo el ancho, repartidos (varias acciones del mismo peso). */
  extendida?: boolean;
}) {
  const contenido = (movil: boolean) => (
    <div
      className={cx(
        'flex items-center gap-3',
        movil ? 'mx-auto max-w-5xl px-3 py-2' : 'border-t border-borde pt-4',
      )}
    >
      {detalle && <div className="min-w-0 flex-1">{detalle}</div>}
      <div
        className={cx(
          'flex gap-2',
          extendida ? 'min-w-0 flex-1' : 'shrink-0',
          !detalle && !extendida && 'ml-auto',
        )}
      >
        {children}
      </div>
    </div>
  );

  if (!fija) return contenido(false);
  return (
    <>
      {!soloMovil && <div className="hidden md:block">{contenido(false)}</div>}
      {/* El hueco que ocupa la barra fija en el movil. */}
      <div aria-hidden className="h-16 md:hidden" />
      {createPortal(
        <div
          data-barra-accion
          className="capa-flotante fixed inset-x-0 bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom))] z-20 border-t border-borde md:hidden"
        >
          {contenido(true)}
        </div>,
        document.body,
      )}
    </>
  );
}
