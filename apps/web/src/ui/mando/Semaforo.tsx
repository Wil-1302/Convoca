import type { Semaforo as Luz } from '@convoca/compartido';
import { cx } from '../cx';

const LUCES: Record<Luz, { clase: string; texto: string }> = {
  verde: { clase: 'bg-aprobado', texto: 'A tiempo' },
  ambar: { clase: 'bg-observado', texto: 'Pasó la mitad del plazo' },
  // Vencida: esta viva y pide atencion, asi que late.
  rojo: { clase: 'bg-rechazado text-rechazado latido', texto: 'Plazo vencido' },
};

/** Semaforo de espera: color + texto, nunca solo el color. */
export function Semaforo({ luz, conTexto = false }: { luz: Luz; conTexto?: boolean }) {
  const { clase, texto } = LUCES[luz];
  return (
    <span className="inline-flex items-center gap-2" title={texto}>
      <span aria-hidden className={cx('block size-2.5 shrink-0 rounded-full', clase)} />
      <span className={conTexto ? 'text-[12px] text-texto-2' : 'sr-only'}>{texto}</span>
    </span>
  );
}
