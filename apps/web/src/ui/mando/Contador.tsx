import { animate, useInView, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { cx } from '../cx';
import { EASE_SALIDA, MOVIMIENTO } from '../movimiento';

/**
 * Cifra que cuenta desde 0 hasta `valor` al entrar en vista (MOVIMIENTO.contador). Los
 * lectores de pantalla leen solo el valor final. Con prefers-reduced-motion aparece fija.
 */
export function Contador({
  valor,
  formato = (n) => String(Math.round(n)),
  className,
}: {
  valor: number;
  formato?: (n: number) => string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const visible = useInView(ref, { once: true });
  const quieto = useReducedMotion();
  const [mostrado, setMostrado] = useState(0);

  useEffect(() => {
    if (!visible || quieto) return;
    const control = animate(0, valor, {
      duration: MOVIMIENTO.contador.duracion,
      ease: EASE_SALIDA,
      onUpdate: setMostrado,
    });
    return () => {
      control.stop();
    };
  }, [visible, quieto, valor]);

  return (
    <span ref={ref} className={cx('font-cifra tabular-nums', className)}>
      <span aria-hidden>{formato(quieto ? valor : mostrado)}</span>
      <span className="sr-only">{formato(valor)}</span>
    </span>
  );
}
