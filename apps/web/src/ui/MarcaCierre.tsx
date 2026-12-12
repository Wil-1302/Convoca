import { Hourglass } from 'lucide-react';
import { useEffect, useState } from 'react';
import { textoCierre } from '../utils/eventos';
import { useEnVista } from '../utils/useEnVista';
import { cx } from './cx';

/**
 * "Cierra en N dias" cuando faltan 7 dias o menos para el cierre de inscripcion. Con menos de
 * 48 h cuenta en horas y brilla (lo unico vivo de una tarjeta), pero solo mientras se ve.
 */
export function MarcaCierre({ cierre }: { cierre: string | null }) {
  const [ref, enVista] = useEnVista<HTMLSpanElement>();
  const [ahora, setAhora] = useState(() => Date.now());
  // Se actualiza cada minuto, y solo si esta en pantalla.
  useEffect(() => {
    if (!enVista || !cierre) return;
    const reloj = window.setInterval(() => {
      setAhora(Date.now());
    }, 60_000);
    return () => {
      window.clearInterval(reloj);
    };
  }, [enVista, cierre]);

  const marca = cierre ? textoCierre(cierre, ahora) : null;
  if (!marca) return <span ref={ref} hidden />;
  return (
    <span
      ref={ref}
      className={cx(
        'inline-flex items-center gap-1.5 rounded-chip border px-2 py-0.5 font-cifra text-[12px] font-medium tabular-nums',
        marca.vivo
          ? 'border-vivo/50 bg-vivo/10 text-vivo'
          : 'border-observado/40 bg-observado/10 text-observado',
      )}
    >
      {marca.vivo ? (
        <span
          aria-hidden
          className={cx('size-2 shrink-0 rounded-full bg-vivo', enVista && 'latido-vivo')}
        />
      ) : (
        <Hourglass aria-hidden className="size-3.5" />
      )}
      {marca.texto}
    </span>
  );
}
