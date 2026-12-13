import { Check, CloudOff, CloudUpload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cx } from './cx';

export type FaseGuardado = 'listo' | 'guardando' | 'guardado' | 'sin-conexion';

/** "hace 5 s", "hace 3 min", "a las 10:42". */
function cuanto(desde: number, ahora: number): string {
  const segundos = Math.max(0, Math.round((ahora - desde) / 1000));
  if (segundos < 5) return 'recién';
  if (segundos < 60) return `hace ${segundos} s`;
  if (segundos < 3600) return `hace ${Math.floor(segundos / 60)} min`;
  return `a las ${new Date(desde).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}`;
}

/**
 * El guardado automatico, a la vista: «Guardado hace 5 s», «Guardando…» o, sin conexion,
 * que lo guardara apenas vuelva. El tiempo se mueve solo (cada segundo); a los lectores de
 * pantalla solo se les anuncia el cambio de fase, no cada segundo.
 */
export function EstadoGuardado({
  fase,
  guardadoEn,
  className,
}: {
  fase: FaseGuardado;
  /** Cuando se guardo por ultima vez (ms), o null si todavia nada. */
  guardadoEn: number | null;
  className?: string;
}) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (guardadoEn === null) return;
    const reloj = window.setInterval(() => {
      setAhora(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(reloj);
    };
  }, [guardadoEn]);

  const sinConexion = fase === 'sin-conexion';
  return (
    <p
      className={cx(
        'flex min-h-6 items-center gap-1.5 text-[13px]',
        sinConexion ? 'text-observado' : 'text-texto-2',
        className,
      )}
    >
      {fase === 'guardando' ? (
        <CloudUpload aria-hidden className="size-4" />
      ) : sinConexion ? (
        <CloudOff aria-hidden className="size-4" />
      ) : fase === 'guardado' ? (
        <Check aria-hidden className="size-4 text-aprobado" />
      ) : null}
      <span aria-live="polite">
        {fase === 'guardando'
          ? 'Guardando…'
          : sinConexion
            ? 'Sin conexión: lo guardamos apenas vuelva.'
            : fase === 'guardado'
              ? 'Guardado'
              : 'Tu borrador se guarda solo.'}
      </span>
      {fase === 'guardado' && guardadoEn !== null && (
        <span aria-hidden className="font-cifra whitespace-nowrap tabular-nums">
          {cuanto(guardadoEn, ahora)}
        </span>
      )}
      {sinConexion && <span className="text-texto-2">Reintentando…</span>}
    </p>
  );
}
