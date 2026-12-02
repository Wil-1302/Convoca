import { AlertTriangle, RotateCw } from 'lucide-react';
import { mensajeDeError } from '../utils/errores';
import { Boton } from './Boton';
import { cx } from './cx';

/** Un error en lenguaje humano, con la opcion de reintentar. */
export function MensajeError({
  error,
  titulo = 'No pudimos cargar esto',
  onReintentar,
  className,
}: {
  error: unknown;
  titulo?: string;
  onReintentar?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cx(
        'flex flex-col gap-3 rounded-tarjeta border border-rechazado/30 bg-rechazado/5 p-4 sm:flex-row sm:items-center',
        className,
      )}
    >
      <AlertTriangle aria-hidden className="size-5 shrink-0 text-rechazado" />
      <div className="flex-1">
        <p className="font-medium">{titulo}</p>
        <p className="text-[14px] text-tinta/80">{mensajeDeError(error)}</p>
      </div>
      {onReintentar && (
        <Boton icono={RotateCw} onClick={onReintentar}>
          Reintentar
        </Boton>
      )}
    </div>
  );
}

/** Error de un formulario o de una accion: una linea bajo el boton. */
export function ErrorEnLinea({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="flex items-start gap-2 text-[14px] text-rechazado">
      <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
      {mensajeDeError(error)}
    </p>
  );
}
