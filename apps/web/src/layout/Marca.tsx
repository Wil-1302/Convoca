import { ESCUELA } from '@convoca/compartido';
import { Link } from 'react-router-dom';
import efpisc from '../assets/marca/efpisc.webp';
import efpiscBlanco from '../assets/marca/efpisc-blanco.webp';
import undac from '../assets/marca/undac.webp';
import undacBlanco from '../assets/marca/undac-blanco.webp';
import { cx } from '../ui/cx';

/**
 * Los dos logos de la institucion, lado a lado: UNDAC y EFPISC. En color sobre la tinta del
 * fondo (los dos traen su propio contorno claro); `blanco` para usos monocromos (el pie).
 * Las imagenes miden 192 px de alto: nitidas hasta 64 px en pantallas 3x y 96 px en 2x.
 */
export function Logos({
  alto = 32,
  blanco = false,
  className,
}: {
  alto?: number;
  blanco?: boolean;
  className?: string;
}) {
  return (
    <span className={cx('inline-flex shrink-0 items-center gap-2', className)}>
      <img
        src={blanco ? undacBlanco : undac}
        alt="UNDAC"
        width={Math.round((alto * 167) / 192)}
        height={alto}
        decoding="async"
      />
      <img
        src={blanco ? efpiscBlanco : efpisc}
        alt="EFPISC"
        width={Math.round((alto * 187) / 192)}
        height={alto}
        decoding="async"
      />
    </span>
  );
}

/**
 * Marca de Convoca en el marco: los logos, una linea fina y el nombre con "EFPISC · UNDAC".
 * Lleva al inicio.
 */
export function Marca({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      aria-label="Convoca, ir al inicio"
      className={cx('inline-flex min-h-11 items-center gap-3 rounded-control', className)}
    >
      <Logos alto={30} />
      <span aria-hidden className="h-8 w-px bg-borde-fuerte" />
      <span className="flex flex-col leading-none">
        <span className="font-titulo text-[20px] font-semibold tracking-[-0.01em]">Convoca</span>
        <span className="mt-1 font-cifra text-[10.5px] tracking-[0.08em] whitespace-nowrap text-texto-2 uppercase">
          {ESCUELA.corto}
        </span>
      </span>
    </Link>
  );
}
