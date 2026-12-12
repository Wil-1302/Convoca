import { Hourglass } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useEnVista } from '../utils/useEnVista';
import { faltaPara } from '../utils/eventos';
import { fechaLarga, hora } from '../utils/formato';

const SEGUNDO = 1000;
const HORA = 3_600_000;
const dos = (n: number) => String(n).padStart(2, '0');
import { cx } from './cx';

/**
 * Cuenta regresiva grande hasta el cierre de la inscripcion, con la fecha y hora de Lima.
 * Con menos de 48 h es lo vivo de la pantalla: cuenta segundos y brilla. Fuera de la vista
 * no corre (ni el reloj ni el brillo).
 */
export function CuentaCierre({ cierre }: { cierre: string }) {
  const [ref, enVista] = useEnVista<HTMLDivElement>('0px');
  const [ahora, setAhora] = useState(() => Date.now());
  const falta = faltaPara(cierre, ahora);
  const viva = falta.ms > 0 && falta.ms < 48 * HORA;

  useEffect(() => {
    if (!enVista || falta.ms <= 0) return;
    const reloj = window.setInterval(
      () => {
        setAhora(Date.now());
      },
      viva ? SEGUNDO : 30 * SEGUNDO,
    );
    return () => {
      window.clearInterval(reloj);
    };
  }, [enVista, viva, falta.ms]);

  const cerrada = falta.ms <= 0;
  const piezas = viva
    ? [
        [falta.horas + falta.dias * 24, 'horas'],
        [falta.minutos, 'min'],
        [falta.segundos, 's'],
      ]
    : [
        [falta.dias, falta.dias === 1 ? 'día' : 'días'],
        [falta.horas, 'horas'],
        [falta.minutos, 'min'],
      ];

  return (
    <div
      ref={ref}
      className={cx(
        'flex flex-col gap-3 rounded-tarjeta border bg-superficie p-4',
        viva ? 'border-vivo/40' : 'border-borde',
      )}
    >
      <p className="flex items-center gap-2 font-cifra text-[11px] tracking-[0.08em] text-texto-2 uppercase">
        {viva ? (
          <span
            aria-hidden
            className={cx('size-2 rounded-full bg-vivo', enVista && 'latido-vivo')}
          />
        ) : (
          <Hourglass aria-hidden className="size-3.5" />
        )}
        {cerrada ? 'Inscripción cerrada' : 'La inscripción cierra en'}
      </p>
      {!cerrada && (
        <p
          className={cx(
            'flex items-baseline gap-3 font-cifra tabular-nums',
            viva
              ? 'text-vivo [text-shadow:0_0_14px_color-mix(in_srgb,var(--vivo)_50%,transparent)]'
              : 'text-texto',
          )}
          role="timer"
          aria-live="off"
        >
          {piezas.map(([valor, unidad]) => (
            <span key={unidad} className="flex items-baseline gap-1">
              <span className="text-[34px] leading-none font-medium sm:text-[40px]">
                {dos(Number(valor))}
              </span>
              <span className="text-[12px] text-texto-2 [text-shadow:none]">{unidad}</span>
            </span>
          ))}
        </p>
      )}
      <p className="text-[14px] text-texto-2">
        {cerrada ? 'Cerró el ' : 'Hasta el '}
        <span className="font-medium text-texto tabular-nums">
          {fechaLarga(cierre)}, {hora(cierre)}
        </span>{' '}
        (hora de Lima)
      </p>
    </div>
  );
}
