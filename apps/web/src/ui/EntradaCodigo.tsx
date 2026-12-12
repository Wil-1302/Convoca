import { forwardRef, type InputHTMLAttributes } from 'react';
import { clasesControl } from './clases';
import { cx } from './cx';

/**
 * El codigo de 6 digitos que llega por correo: un solo campo grande en monoespaciada, con
 * teclado numerico en el movil y autocompletado del codigo (one-time-code).
 */
export const EntradaCodigo = forwardRef<
  HTMLInputElement,
  Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { invalido?: boolean }
>(function EntradaCodigo({ invalido = false, className, ...resto }, ref) {
  return (
    <input
      ref={ref}
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      pattern="\d{6}"
      placeholder="000000"
      aria-invalid={invalido || undefined}
      className={cx(
        clasesControl(invalido),
        'min-h-14 text-center font-cifra text-[26px] tracking-[0.45em] tabular-nums',
        className,
      )}
      {...resto}
    />
  );
});
