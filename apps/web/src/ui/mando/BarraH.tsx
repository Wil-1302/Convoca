import { motion } from 'motion/react';
import { cx } from '../cx';

/**
 * Barra horizontal en SVG (pista + relleno) que se llena al entrar en vista. `fraccion`
 * entre 0 y 1. Solo dibuja: el valor y su etiqueta los escribe quien la usa, en texto.
 */
export function BarraH({
  fraccion,
  resaltada = false,
  className,
}: {
  fraccion: number;
  resaltada?: boolean;
  className?: string;
}) {
  const lleno = Math.min(1, Math.max(0, fraccion)) * 100;
  return (
    <svg
      viewBox="0 0 100 6"
      preserveAspectRatio="none"
      aria-hidden
      className={cx('h-1.5 w-full overflow-hidden rounded-full', className)}
    >
      <rect width="100" height="6" className="fill-tinta/10" />
      <motion.rect
        height="6"
        className={resaltada ? 'fill-apoyo' : 'fill-tinta/45'}
        initial={{ width: 0 }}
        whileInView={{ width: lleno }}
        viewport={{ once: true }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      />
    </svg>
  );
}
