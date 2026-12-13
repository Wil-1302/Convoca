import { MailCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { iniciales, nombre } from '../utils/formato';
import { cx } from './cx';

/**
 * Una persona en una lista (participantes, resultados de busqueda): iniciales, nombre, una
 * linea de contexto y, a la derecha, su accion. Quien todavia no tiene cuenta lo dice con
 * icono y texto: le llego (o le llegara) un correo para crearla.
 */
export function FilaPersona({
  persona,
  detalle,
  sinCuenta = false,
  accion,
  className,
}: {
  persona: { nombres: string; apellidos: string };
  detalle?: ReactNode;
  sinCuenta?: boolean;
  accion?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('flex min-h-14 items-center gap-3 px-3 py-2', className)}>
      <span
        aria-hidden
        className={cx(
          'flex size-8 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold',
          sinCuenta ? 'border border-dashed border-borde-fuerte text-texto-2' : 'bg-texto/8',
        )}
      >
        {iniciales(persona)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{nombre(persona)}</span>
        {detalle && <span className="block text-[13px] text-texto-2 tabular-nums">{detalle}</span>}
        {sinCuenta && (
          <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-apoyo">
            <MailCheck aria-hidden className="size-3.5 shrink-0" />
            Sin cuenta todavía: le avisamos por correo
          </span>
        )}
      </span>
      {accion}
    </div>
  );
}
