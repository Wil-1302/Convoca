import type { ReactNode } from 'react';
import { Contador } from './Contador';
import { Etiqueta } from './Pieza';

/**
 * El dato principal del tablero: una cifra grande (56-88 px, monoespaciada) que cuenta al
 * entrar, su frase de contexto y, a la derecha, lo que la acompane (acciones o cifras
 * secundarias). Es lo primero que se lee en los cinco segundos.
 */
export function DatoPrincipal({
  etiqueta,
  valor,
  formato,
  unidad,
  frase,
  lateral,
  id = 'dato-principal',
}: {
  etiqueta: string;
  valor: number;
  formato?: (n: number) => string;
  unidad?: string;
  frase: ReactNode;
  lateral?: ReactNode;
  id?: string;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-5 rounded-tarjeta border border-borde bg-superficie p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6"
    >
      <div className="flex flex-col gap-2">
        <Etiqueta id={id}>{etiqueta}</Etiqueta>
        <p className="flex items-baseline gap-3">
          <Contador
            valor={valor}
            formato={formato}
            className="text-[56px] leading-none font-semibold tracking-[-0.03em] sm:text-[80px]"
          />
          {unidad && <span className="text-[17px] text-texto-2">{unidad}</span>}
        </p>
        <p className="max-w-md text-[15px] text-texto-2">{frase}</p>
      </div>
      {lateral && (
        <div className="flex shrink-0 flex-col gap-3 whitespace-nowrap sm:items-end">{lateral}</div>
      )}
    </section>
  );
}

/** Cifra secundaria junto al dato principal. */
export function CifraMenor({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex flex-col sm:items-end">
      <span className="font-cifra text-[26px] leading-tight font-medium tabular-nums">
        {children}
      </span>
      <span className="text-[12px] text-texto-2">{etiqueta}</span>
    </div>
  );
}
