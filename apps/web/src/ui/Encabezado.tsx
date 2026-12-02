import type { ReactNode } from 'react';

/** Titulo de pantalla con su bajada y, si hay, la accion principal a la derecha. */
export function Encabezado({
  titulo,
  bajada,
  antetitulo,
  accion,
}: {
  titulo: ReactNode;
  bajada?: ReactNode;
  antetitulo?: ReactNode;
  accion?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        {antetitulo && (
          <p className="text-[12px] font-semibold tracking-wide text-tinta/70 uppercase">
            {antetitulo}
          </p>
        )}
        <h1 className="text-[28px] sm:text-[32px]">{titulo}</h1>
        {bajada && <p className="text-tinta/70">{bajada}</p>}
      </div>
      {accion && <div className="shrink-0">{accion}</div>}
    </header>
  );
}
