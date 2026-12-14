import { ESCUELA } from '@convoca/compartido';
import { Link } from 'react-router-dom';
import efpisc64 from '../assets/marca/efpisc-64.webp';
import efpisc112 from '../assets/marca/efpisc-112.webp';
import efpisc from '../assets/marca/efpisc.webp';
import efpiscBlanco64 from '../assets/marca/efpisc-blanco-64.webp';
import efpiscBlanco112 from '../assets/marca/efpisc-blanco-112.webp';
import efpiscBlanco from '../assets/marca/efpisc-blanco.webp';
import undac64 from '../assets/marca/undac-64.webp';
import undac112 from '../assets/marca/undac-112.webp';
import undac from '../assets/marca/undac.webp';
import undacBlanco64 from '../assets/marca/undac-blanco-64.webp';
import undacBlanco112 from '../assets/marca/undac-blanco-112.webp';
import undacBlanco from '../assets/marca/undac-blanco.webp';
import { cx } from '../ui/cx';

/** Cada logo en tres altos (64, 112 y 192 px), con el ancho de cada uno para el srcset. */
const LOGOS = {
  undac: {
    proporcion: 167 / 192,
    color: [undac64, undac112, undac],
    blanco: [undacBlanco64, undacBlanco112, undacBlanco],
  },
  efpisc: {
    proporcion: 187 / 192,
    color: [efpisc64, efpisc112, efpisc],
    blanco: [efpiscBlanco64, efpiscBlanco112, efpiscBlanco],
  },
} as const;
const ALTOS = [64, 112, 192] as const;

function Logo({
  cual,
  alto,
  blanco,
  diferido,
  decorativo,
}: {
  cual: keyof typeof LOGOS;
  alto: number;
  blanco: boolean;
  diferido: boolean;
  decorativo: boolean;
}) {
  const { proporcion, color, blanco: monocromo } = LOGOS[cual];
  const archivos = blanco ? monocromo : color;
  const ancho = Math.round(alto * proporcion);
  return (
    <img
      src={archivos[2]}
      srcSet={archivos
        .map((a, i) => `${a} ${Math.round((ALTOS[i] ?? 192) * proporcion)}w`)
        .join(', ')}
      sizes={`${ancho}px`}
      alt={decorativo ? '' : cual.toUpperCase()}
      width={ancho}
      height={alto}
      decoding="async"
      loading={diferido ? 'lazy' : undefined}
    />
  );
}

/**
 * Los dos logos de la institucion, lado a lado: UNDAC y EFPISC. En color sobre la tinta del
 * fondo (los dos traen su propio contorno claro); `blanco` para usos monocromos (el pie).
 * Del tamaño justo: el navegador elige entre 64, 112 y 192 px de alto segun el alto en
 * pantalla y la densidad (a 30 px en un celular 2x baja el de 64: 4 kB en vez de 20). Nitidos
 * hasta 64 px de alto en pantallas 3x y 96 px en 2x.
 */
export function Logos({
  alto = 32,
  blanco = false,
  diferido = false,
  decorativo = false,
  className,
}: {
  alto?: number;
  blanco?: boolean;
  /** Junto al nombre escrito (la marca de Convoca): el texto ya dice todo, los logos se callan. */
  decorativo?: boolean;
  /** Debajo del pliegue (el pie): se piden recien al acercarse, sin quitarle red a lo de arriba. */
  diferido?: boolean;
  className?: string;
}) {
  return (
    <span className={cx('inline-flex shrink-0 items-center gap-2', className)}>
      <Logo cual="undac" alto={alto} blanco={blanco} diferido={diferido} decorativo={decorativo} />
      <Logo cual="efpisc" alto={alto} blanco={blanco} diferido={diferido} decorativo={decorativo} />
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
      className={cx('inline-flex min-h-11 items-center gap-3 rounded-control', className)}
    >
      <Logos alto={30} decorativo />
      <span aria-hidden className="h-8 w-px bg-borde-fuerte" />
      <span className="flex flex-col leading-none">
        <span className="font-titulo text-[20px] font-semibold tracking-[-0.01em]">Convoca</span>
        <span className="mt-1 font-cifra text-[10.5px] tracking-[0.08em] whitespace-nowrap text-texto-2 uppercase">
          {ESCUELA.corto}
        </span>
      </span>
      <span className="sr-only">, ir al inicio</span>
    </Link>
  );
}
