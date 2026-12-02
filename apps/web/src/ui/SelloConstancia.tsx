import { useId } from 'react';
import { fechaCorta } from '../utils/formato';
import { cx } from './cx';

/**
 * Sello circular tipo timbre para una solicitud APROBADA: texto en el anillo, el codigo de
 * la solicitud al centro y la fecha de aprobacion. Va ligeramente girado, como un timbre de
 * verdad. Es decorativo: el estado ya se dice con EstadoChip, asi que el texto alternativo
 * lo resume.
 */
export function SelloConstancia({
  codigo,
  fecha,
  className,
}: {
  codigo: string;
  /** Fecha de la ultima firma (ISO). */
  fecha: string | null;
  className?: string;
}) {
  const id = useId();
  const anillo = `${id}-anillo`;
  return (
    <svg
      viewBox="0 0 200 200"
      role="img"
      aria-label={`Sello de aprobación de la solicitud ${codigo}`}
      className={cx('size-36 -rotate-[8deg] text-aprobado', className)}
    >
      <defs>
        <path id={anillo} d="M100,100 m-72,0 a72,72 0 1,1 144,0 a72,72 0 1,1 -144,0" />
      </defs>
      <circle cx="100" cy="100" r="94" fill="none" stroke="currentColor" strokeWidth="3" />
      <circle cx="100" cy="100" r="86" fill="none" stroke="currentColor" strokeWidth="1" />
      <circle cx="100" cy="100" r="62" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <text
        fill="currentColor"
        fontFamily="var(--font-titulo)"
        fontSize="12.5"
        fontWeight="600"
        letterSpacing="2.2"
      >
        <textPath href={`#${anillo}`} startOffset="0">
          ESCUELA DE INGENIERÍA DE SISTEMAS · UNDAC ·
        </textPath>
      </text>
      <text
        x="100"
        y="90"
        textAnchor="middle"
        fill="currentColor"
        fontFamily="var(--font-titulo)"
        fontSize="16"
        fontWeight="700"
        letterSpacing="1"
      >
        APROBADA
      </text>
      <line x1="66" y1="98" x2="134" y2="98" stroke="currentColor" strokeWidth="1" />
      <text
        x="100"
        y="114"
        textAnchor="middle"
        fill="currentColor"
        fontFamily="var(--font-sans)"
        fontSize="9"
        fontWeight="600"
        textLength={codigo.length > 16 ? 104 : undefined}
        lengthAdjust="spacingAndGlyphs"
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {codigo}
      </text>
      {fecha && (
        <text
          x="100"
          y="127"
          textAnchor="middle"
          fill="currentColor"
          fontFamily="var(--font-sans)"
          fontSize="10"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {fechaCorta(fecha)}
        </text>
      )}
    </svg>
  );
}
