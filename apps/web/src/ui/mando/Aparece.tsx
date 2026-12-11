import { motion } from 'motion/react';
import type { ReactNode } from 'react';

/**
 * Una pieza del mando que aparece al entrar en vista al desplazarse: sube 12 px y se hace
 * visible, una sola vez. `orden` escalona las piezas de una misma fila (30 ms cada una).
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
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -40px 0px' }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1], delay: orden * 0.03 }}
    >
      {children}
    </motion.div>
  );
}
