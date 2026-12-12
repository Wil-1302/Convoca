import { motion } from 'motion/react';
import { Children, createContext, useContext, type ReactNode } from 'react';
import { EASE_SALIDA, MOVIMIENTO } from './movimiento';

/** La posicion de cada elemento en su lista, para escalonar la entrada. */
const PosicionCascada = createContext(0);

/** Escalon maximo: lo que asoma al hacer scroll no espera mas de 4 pasos (120 ms). */
const ESCALONES = 4;

/**
 * Lista que entra en cascada (MOVIMIENTO.cascada): 40 ms entre elementos, 220 ms cada uno.
 * Cada elemento entra cuando asoma, una sola vez: en una lista larga lo que esta fuera de la
 * pantalla no se anima (ni gasta cuadros) hasta que llega a ella.
 * Con prefers-reduced-motion no se mueve (MotionConfig reducedMotion="user" en main.tsx).
 */
export function Cascada({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <ul className={className}>
      {Children.map(children, (hijo, i) => (
        <PosicionCascada.Provider value={i}>{hijo}</PosicionCascada.Provider>
      ))}
    </ul>
  );
}

export function ElementoCascada({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const posicion = useContext(PosicionCascada);
  return (
    <motion.li
      className={className}
      initial={{ opacity: 0, y: MOVIMIENTO.cascada.desplazamiento }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.05 }}
      transition={{
        duration: MOVIMIENTO.cascada.duracion,
        ease: EASE_SALIDA,
        delay: (posicion % ESCALONES) * MOVIMIENTO.cascada.paso,
      }}
    >
      {children}
    </motion.li>
  );
}
