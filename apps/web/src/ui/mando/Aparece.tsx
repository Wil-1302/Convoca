import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { EASE_SALIDA, MOVIMIENTO } from '../movimiento';

/**
 * Aparicion al hacer scroll (MOVIMIENTO.aparicion): el bloque sube 16 px y se hace visible
 * cuando asoma, una sola vez. `orden` escalona los bloques de una misma fila (un paso de
 * cascada cada uno).
 * Con prefers-reduced-motion no se mueve (MotionConfig reducedMotion="user").
 */
export function Aparece({
  children,
  orden = 0,
  className,
}: {
  children: ReactNode;
  orden?: number;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: MOVIMIENTO.aparicion.desplazamiento }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: MOVIMIENTO.aparicion.umbral }}
      transition={{
        duration: MOVIMIENTO.aparicion.duracion,
        ease: EASE_SALIDA,
        delay: orden * MOVIMIENTO.cascada.paso,
      }}
    >
      {children}
    </motion.div>
  );
}
