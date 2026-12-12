import { Check } from 'lucide-react';
import { cx } from './cx';

/**
 * En que paso va un flujo corto (registro, recuperar la contrasena): rotulo tecnico
 * («01»), el nombre y el paso actual en cian. Los ya hechos llevan su visto.
 */
export function Pasos({ pasos, actual }: { pasos: readonly string[]; actual: number }) {
  return (
    <ol className="flex gap-2" aria-label="Pasos">
      {pasos.map((paso, i) => {
        const hecho = i < actual;
        const ahora = i === actual;
        return (
          <li
            key={paso}
            aria-current={ahora ? 'step' : undefined}
            className={cx(
              'flex min-w-0 flex-1 flex-col gap-1 border-t-2 pt-2',
              ahora ? 'border-acento' : hecho ? 'border-texto-2' : 'border-borde-fuerte',
            )}
          >
            <span
              className={cx(
                'flex items-center gap-1 font-cifra text-[11px] tracking-[0.08em]',
                ahora ? 'text-acento' : 'text-texto-2',
              )}
            >
              {hecho ? (
                <Check aria-label="Hecho" className="size-3.5" strokeWidth={2.5} />
              ) : (
                String(i + 1).padStart(2, '0')
              )}
            </span>
            <span className={cx('truncate text-[13px]', ahora ? 'text-texto' : 'text-texto-2')}>
              {paso}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
