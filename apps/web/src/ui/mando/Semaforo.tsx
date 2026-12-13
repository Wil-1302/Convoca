import type { Semaforo as Luz } from '@convoca/compartido';
import { cx } from '../cx';

/** Por dias de espera (semaforoDeEspera): verde hasta 2, ambar de 3 a 5, rojo desde 6. */
const LUCES: Record<Luz, { clase: string; texto: string }> = {
  verde: { clase: 'bg-aprobado', texto: 'Espera hasta 2 días' },
  ambar: { clase: 'bg-observado', texto: 'Espera de 3 a 5 días' },
  // Lleva una semana: pide atencion, asi que late (sin brillo).
  rojo: { clase: 'bg-rechazado text-rechazado latido', texto: 'Espera 6 días o más' },
};

const diasEnTexto = (dias: number): string =>
  dias === 0 ? 'Llegó hoy' : dias === 1 ? '1 día' : `${dias} días`;

/**
 * Semaforo de espera: color + texto, nunca solo el color. Con `dias`, la cifra al lado
 * ("4 días"); sin ella, el texto del tramo (o solo para lectores de pantalla).
 */
export function Semaforo({
  luz,
  conTexto = false,
  dias,
}: {
  luz: Luz;
  conTexto?: boolean;
  dias?: number;
}) {
  const { clase, texto } = LUCES[luz];
  return (
    <span className="inline-flex items-center gap-2" title={texto}>
      <span aria-hidden className={cx('block size-2.5 shrink-0 rounded-full', clase)} />
      {dias === undefined ? (
        <span className={conTexto ? 'text-[12px] text-texto-2' : 'sr-only'}>{texto}</span>
      ) : (
        <span className="font-cifra text-[13px] tabular-nums">
          {diasEnTexto(dias)}
          <span className="sr-only"> esperando</span>
        </span>
      )}
    </span>
  );
}
