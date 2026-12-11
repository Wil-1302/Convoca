import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';

/**
 * Fondo del mando: la reticula fina, que se desplaza mas lento que el contenido (paralaje
 * de hasta 40 px). Decorativa: aria-hidden y sin eventos.
 */
export function Reticula() {
  const quieto = useReducedMotion();
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 1000], [0, quieto ? 0 : -40], { clamp: true });
  return (
    <motion.div
      aria-hidden
      style={{ y }}
      className="reticula pointer-events-none absolute inset-x-0 -top-6 h-[140%]"
    />
  );
}
