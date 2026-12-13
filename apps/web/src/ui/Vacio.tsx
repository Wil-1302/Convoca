import type { ReactNode } from 'react';
import { cx } from './cx';

/**
 * Estado vacio: una ilustracion sencilla de linea, una frase y una accion. Las
 * ilustraciones son SVG propios en tinta y apoyo, sin relleno de color.
 */
export type Ilustracion =
  'calendario' | 'carpeta' | 'bandeja' | 'campana' | 'lupa' | 'sello' | 'aldia';

const trazo = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const DIBUJOS: Record<Ilustracion, ReactNode> = {
  calendario: (
    <>
      <rect x="18" y="24" width="84" height="70" rx="8" {...trazo} />
      <path d="M18 42h84M40 16v16M80 16v16" {...trazo} />
      <path d="M36 58h10M55 58h10M74 58h10M36 74h10M55 74h10" {...trazo} className="text-texto-3" />
      <circle cx="79" cy="75" r="9" {...trazo} className="text-apoyo" />
    </>
  ),
  carpeta: (
    <>
      <path
        d="M16 36a6 6 0 0 1 6-6h22l8 9h46a6 6 0 0 1 6 6v43a6 6 0 0 1-6 6H22a6 6 0 0 1-6-6z"
        {...trazo}
      />
      <path d="M40 62h40M40 74h26" {...trazo} className="text-texto-3" />
      <path d="M84 20l4 8 8 1-6 6 2 8-8-4-8 4 2-8-6-6 8-1z" {...trazo} className="text-apoyo" />
    </>
  ),
  bandeja: (
    <>
      <path d="M20 62l12-34h56l12 34v24a6 6 0 0 1-6 6H26a6 6 0 0 1-6-6z" {...trazo} />
      <path d="M20 62h22l6 10h24l6-10h22" {...trazo} />
      <path d="M52 44l6 6 12-12" {...trazo} className="text-apoyo" />
    </>
  ),
  campana: (
    <>
      <path d="M38 78V54a22 22 0 0 1 44 0v24l8 8H30z" {...trazo} />
      <path d="M52 94a8 8 0 0 0 16 0" {...trazo} />
      <path d="M92 30l8-6M96 44h9M28 30l-8-6" {...trazo} className="text-apoyo" />
    </>
  ),
  lupa: (
    <>
      <circle cx="52" cy="52" r="26" {...trazo} />
      <path d="M71 71l22 22" {...trazo} strokeWidth={4} />
      <path d="M42 52h20" {...trazo} className="text-apoyo" />
    </>
  ),
  // Al dia: la bandeja vacia con el visto y destellos alrededor (celebra, sin brillar).
  aldia: (
    <>
      <path d="M24 66l10-28h52l10 28v20a6 6 0 0 1-6 6H30a6 6 0 0 1-6-6z" {...trazo} />
      <path d="M24 66h20l5 9h22l5-9h20" {...trazo} />
      <path d="M48 46l9 9 16-17" {...trazo} className="text-aprobado" strokeWidth={2.5} />
      <path d="M60 8v9M30 18l5 6M90 18l-5 6M14 40h8M98 40h8" {...trazo} className="text-apoyo" />
      <circle cx="104" cy="22" r="2.5" {...trazo} className="text-texto-3" />
      <circle cx="16" cy="24" r="2.5" {...trazo} className="text-texto-3" />
    </>
  ),
  sello: (
    <>
      <circle cx="60" cy="56" r="34" {...trazo} />
      <circle cx="60" cy="56" r="26" {...trazo} className="text-texto-3" />
      <path d="M47 56l9 9 17-18" {...trazo} className="text-apoyo" />
    </>
  ),
};

export function Vacio({
  ilustracion,
  titulo,
  children,
  accion,
  className,
}: {
  ilustracion: Ilustracion;
  titulo: string;
  children?: ReactNode;
  accion?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cx(
        'flex flex-col items-center gap-3 rounded-tarjeta border border-dashed border-borde-fuerte px-6 py-9 text-center',
        className,
      )}
    >
      <svg viewBox="0 0 120 110" aria-hidden className="h-24 w-28 text-texto-2">
        {DIBUJOS[ilustracion]}
      </svg>
      <div className="flex max-w-sm flex-col gap-1">
        <h3 className="text-[17px]">{titulo}</h3>
        {children && <p className="text-[14px] text-texto-2">{children}</p>}
      </div>
      {accion && <div className="mt-1">{accion}</div>}
    </div>
  );
}
