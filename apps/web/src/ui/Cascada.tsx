import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { variantesElemento, variantesLista } from './movimiento';

/**
 * Lista que entra en cascada (MOVIMIENTO.cascada): 40 ms entre elementos, 220 ms cada uno.
 * Con prefers-reduced-motion no se mueve (MotionConfig reducedMotion="user" en main.tsx).
 */
export function Cascada({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.ul className={className} variants={variantesLista} initial="oculto" animate="visible">
      {children}
    </motion.ul>
  );
}

export function ElementoCascada({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.li className={className} variants={variantesElemento}>
      {children}
    </motion.li>
  );
}
