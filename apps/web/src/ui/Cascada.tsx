import { motion } from 'motion/react';
import type { ReactNode } from 'react';

/**
 * Lista que entra en cascada: 30 ms entre elementos, 200 ms cada uno, ease-out. Con
 * prefers-reduced-motion no se mueve (MotionConfig reducedMotion="user" en main.tsx).
 */
const lista = { visible: { transition: { staggerChildren: 0.03 } } };
const elemento = {
  oculto: { opacity: 0, y: 6 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.2, ease: 'easeOut' } },
} as const;

export function Cascada({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.ul className={className} variants={lista} initial="oculto" animate="visible">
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
    <motion.li className={className} variants={elemento}>
      {children}
    </motion.li>
  );
}
