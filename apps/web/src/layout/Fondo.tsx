import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';

/**
 * Fondo de toda Convoca: tinta profunda y la reticula fina, que se desplaza mas lento que el
 * contenido (paralaje de hasta 60 px; solo transform). Una capa fija detras de todo,
 * decorativa: aria-hidden y sin eventos. Con prefers-reduced-motion no se mueve.
 */
export function Fondo() {
  const quieto = useReducedMotion();
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 1500], [0, quieto ? 0 : -60], { clamp: true });
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-fondo">
      {/* Un poco mas de luz arriba, en la misma tinta: profundidad sin manchas de color. */}
      <div className="absolute inset-x-0 top-0 h-[70vh] bg-[radial-gradient(ellipse_80%_60%_at_50%_0%,var(--luz-alta),transparent)]" />
      <motion.div
        style={{ y }}
        className="reticula absolute inset-x-0 top-0 h-[calc(100%+60px)] will-change-transform"
      />
    </div>
  );
}
