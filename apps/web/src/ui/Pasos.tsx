import { Check } from 'lucide-react';
import { cx } from './cx';

/**
 * En que paso va un flujo corto (registro, recuperar la contrasena, un tramite): rotulo
 * tecnico («01»), el nombre y el paso actual en cian. Los ya hechos llevan su visto.
 * En el movil los nombres no caben: van solo las barras y, debajo, «Paso 2 de 4 ·
 * Participantes» (en escritorio esa frase queda para los lectores de pantalla).
 */
export function Pasos({ pasos, actual }: { pasos: readonly string[]; actual: number }) {
  const nombre = pasos[Math.min(actual, pasos.length - 1)];
  return (
    <div className="flex flex-col gap-2">
      <ol className="flex gap-2" aria-label="Pasos">
        {pasos.map((paso, i) => {
          const hecho = i < actual;
          const ahora = i === actual;
          return (
            <li
              key={paso}
              aria-current={ahora ? 'step' : undefined}
              className={cx(
                'flex min-w-0 flex-1 flex-col gap-1 border-t-2 sm:pt-2',
                ahora ? 'border-acento' : hecho ? 'border-texto-2' : 'border-borde-fuerte',
              )}
            >
              <span
                className={cx(
                  'hidden items-center gap-1 font-cifra text-[11px] tracking-[0.08em] sm:flex',
                  ahora ? 'text-acento' : 'text-texto-2',
                )}
              >
                {hecho ? (
                  <Check aria-label="Hecho" className="size-3.5" strokeWidth={2.5} />
                ) : (
                  String(i + 1).padStart(2, '0')
                )}
              </span>
              <span
                className={cx(
                  'hidden truncate text-[13px] sm:block',
                  ahora ? 'text-texto' : 'text-texto-2',
                )}
              >
                {paso}
              </span>
            </li>
          );
        })}
      </ol>
      {actual < pasos.length && (
        <p className="text-[14px] text-texto-2 sm:sr-only">
          <span className="font-cifra tabular-nums">
            Paso {actual + 1} de {pasos.length}
          </span>{' '}
          · <span className="text-texto">{nombre}</span>
        </p>
      )}
    </div>
  );
}
