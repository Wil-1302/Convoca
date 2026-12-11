import { motion } from 'motion/react';
import type { ReactNode } from 'react';

/**
 * Anillo de avance en SVG (p. ej. apoyo aprobado frente al presupuesto). Se traza al entrar
 * en vista. El centro lleva el texto que le pase quien lo usa.
 */
export function Anillo({ fraccion, children }: { fraccion: number; children?: ReactNode }) {
  const radio = 42;
  const circunferencia = 2 * Math.PI * radio;
  const lleno = Math.min(1, Math.max(0, fraccion));
  return (
    <div className="relative size-32 shrink-0">
      <svg viewBox="0 0 100 100" aria-hidden className="size-full -rotate-90">
        <circle cx="50" cy="50" r={radio} fill="none" strokeWidth="8" className="stroke-texto/10" />
        <motion.circle
          cx="50"
          cy="50"
          r={radio}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          className="stroke-apoyo"
          strokeDasharray={circunferencia}
          initial={{ strokeDashoffset: circunferencia }}
          whileInView={{ strokeDashoffset: circunferencia * (1 - lleno) }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {children}
      </div>
    </div>
  );
}
