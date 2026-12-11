import { useEffect, useState } from 'react';
import { cx } from '../cx';

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;

function partes(ms: number): string {
  const d = Math.floor(ms / DIA);
  const h = Math.floor((ms % DIA) / HORA);
  const m = Math.floor((ms % HORA) / MINUTO);
  const s = Math.floor((ms % MINUTO) / 1000);
  const dos = (n: number) => String(n).padStart(2, '0');
  return d > 0 ? `${d}d ${dos(h)}h ${dos(m)}m` : `${dos(h)}h ${dos(m)}m ${dos(s)}s`;
}

/**
 * Cuenta regresiva hasta un cierre. Con menos de 48 h esta "viva": muestra segundos y su
 * cifra brilla (el unico brillo permitido es el de lo vivo). Al llegar a cero, "Cerró".
 */
export function CuentaRegresiva({ hasta }: { hasta: string }) {
  const objetivo = new Date(hasta).getTime();
  const [ahora, setAhora] = useState(() => Date.now());
  const falta = objetivo - ahora;
  const urgente = falta > 0 && falta < 48 * HORA;

  useEffect(() => {
    if (falta <= 0) return;
    const id = window.setInterval(
      () => {
        setAhora(Date.now());
      },
      urgente ? 1000 : 30_000,
    );
    return () => {
      window.clearInterval(id);
    };
  }, [falta, urgente]);

  if (falta <= 0) return <span className="font-cifra text-[13px] text-tinta/60">Cerró</span>;
  return (
    <span
      className={cx(
        'font-cifra text-[14px] font-medium tabular-nums',
        urgente
          ? 'text-vivo [text-shadow:0_0_12px_color-mix(in_srgb,var(--color-vivo)_55%,transparent)]'
          : 'text-tinta',
      )}
    >
      {partes(falta)}
    </span>
  );
}
