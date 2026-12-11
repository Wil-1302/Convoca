import { motion } from 'motion/react';
import { useId } from 'react';
import { fechaCorta } from '../utils/formato';
import { cx } from './cx';
import { EASE_SALIDA, MOVIMIENTO } from './movimiento';

const TEXTO_ANILLO = 'EFPISC · UNDAC · CONVOCA · APROBADA · ';
const R_TEXTO = 73;
const R_MARCAS = 92;

/**
 * Sello de una solicitud APROBADA, la firma de Convoca: un timbre circular de precision.
 * Corona de marcas como un dial, texto en el anillo, y al centro el estado, el codigo y la
 * fecha en cifras monoespaciadas. Entra como un timbre (MOVIMIENTO.sello): llega grande y
 * girado y se asienta, una sola vez al asomar. Es decorativo respecto del estado (que ya
 * dice EstadoChip), asi que el texto alternativo lo resume.
 */
export function SelloConstancia({
  codigo,
  fecha,
  animado = true,
  decorativo = false,
  className,
}: {
  codigo: string;
  /** Fecha de la ultima firma (ISO). */
  fecha: string | null;
  /** Falso para mostrarlo quieto (fondos decorativos, impresion). */
  animado?: boolean;
  /** Solo adorno (el login): oculto a los lectores de pantalla. */
  decorativo?: boolean;
  className?: string;
}) {
  const id = useId();
  const anillo = `${id}-anillo`;
  const { duracion, escalaInicial, giroInicial, giroFinal } = MOVIMIENTO.sello;
  const marcas = Array.from({ length: 72 }, (_, i) => i);

  return (
    <motion.svg
      viewBox="0 0 200 200"
      {...(decorativo
        ? { 'aria-hidden': true }
        : { role: 'img', 'aria-label': `Sello de aprobación de la solicitud ${codigo}` })}
      className={cx('size-44 text-aprobado', className)}
      initial={animado ? { opacity: 0, scale: escalaInicial, rotate: giroInicial } : false}
      whileInView={{ opacity: 1, scale: 1, rotate: giroFinal }}
      style={animado ? undefined : { rotate: giroFinal }}
      viewport={{ once: true, amount: 0.6 }}
      transition={{ duration: duracion, ease: EASE_SALIDA }}
    >
      <defs>
        <path
          id={anillo}
          d={`M100,100 m-${R_TEXTO},0 a${R_TEXTO},${R_TEXTO} 0 1,1 ${2 * R_TEXTO},0 a${R_TEXTO},${R_TEXTO} 0 1,1 -${2 * R_TEXTO},0`}
        />
      </defs>
      {/* Corona: 72 marcas, una mas larga cada 30 grados. */}
      <g stroke="currentColor" strokeLinecap="round">
        {marcas.map((i) => {
          const larga = i % 6 === 0;
          const a = (i * 5 * Math.PI) / 180;
          const r1 = larga ? R_MARCAS - 7 : R_MARCAS - 3.5;
          return (
            <line
              key={i}
              x1={100 + Math.cos(a) * r1}
              y1={100 + Math.sin(a) * r1}
              x2={100 + Math.cos(a) * R_MARCAS}
              y2={100 + Math.sin(a) * R_MARCAS}
              strokeWidth={larga ? 1.6 : 0.8}
              opacity={larga ? 1 : 0.6}
            />
          );
        })}
      </g>
      <circle
        cx="100"
        cy="100"
        r="96"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        opacity=".5"
      />
      <circle cx="100" cy="100" r="81" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <circle
        cx="100"
        cy="100"
        r="62"
        fill="currentColor"
        fillOpacity=".08"
        stroke="currentColor"
        strokeWidth="1"
        strokeDasharray="2 3"
      />
      <text
        fill="currentColor"
        fontFamily="var(--font-cifra)"
        fontSize="10.5"
        fontWeight="600"
        letterSpacing="1.5"
      >
        <textPath
          href={`#${anillo}`}
          startOffset="0"
          textLength={2 * Math.PI * R_TEXTO - 6}
          lengthAdjust="spacing"
        >
          {TEXTO_ANILLO}
        </textPath>
      </text>
      {/* Visto de la aprobacion */}
      <path
        d="M88 72l8 8 16-17"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text
        x="100"
        y="103"
        textAnchor="middle"
        fill="currentColor"
        fontFamily="var(--font-titulo)"
        fontSize="17"
        fontWeight="700"
        letterSpacing="1.5"
      >
        APROBADA
      </text>
      <line x1="62" y1="111" x2="138" y2="111" stroke="currentColor" strokeWidth="0.8" />
      <text
        x="100"
        y="126"
        textAnchor="middle"
        fill="currentColor"
        fontFamily="var(--font-cifra)"
        fontSize="10"
        fontWeight="600"
        textLength={codigo.length > 14 ? 100 : undefined}
        lengthAdjust="spacingAndGlyphs"
      >
        {codigo}
      </text>
      {fecha && (
        <text
          x="100"
          y="140"
          textAnchor="middle"
          fill="currentColor"
          fontFamily="var(--font-cifra)"
          fontSize="10"
          opacity=".85"
        >
          {fechaCorta(fecha)}
        </text>
      )}
    </motion.svg>
  );
}
