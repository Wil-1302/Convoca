import { useEffect, useState } from 'react';
import { haceCuanto } from '../../utils/formato';
import { cx } from '../cx';

/** Punto vivo que late: el unico brillo permitido es el de lo que esta vivo. */
export function PuntoVivo({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        'inline-block size-2 shrink-0 rounded-full bg-vivo animate-latido-vivo',
        className,
      )}
    />
  );
}

/** "En vivo · actualizado hace un momento": los tableros se refrescan solos cada minuto. */
export function EnVivo({ actualizado }: { actualizado: number }) {
  const [, setPulso] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => {
      setPulso((n) => n + 1);
    }, 30_000);
    return () => {
      window.clearInterval(id);
    };
  }, []);

  return (
    <p className="inline-flex shrink-0 items-center gap-2 rounded-full whitespace-nowrap border border-tinta/12 bg-papel/70 px-3 py-1.5 text-[12px] text-tinta/75">
      <PuntoVivo />
      <span className="font-semibold tracking-[0.08em] text-tinta uppercase">En vivo</span>
      <span aria-live="polite">
        · {actualizado ? haceCuanto(new Date(actualizado).toISOString()) : 'ahora'}
      </span>
    </p>
  );
}
