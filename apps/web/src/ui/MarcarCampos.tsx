import type { CampoObservable } from '@convoca/compartido';
import { AlertCircle } from 'lucide-react';
import { Casilla } from './Campos';
import { cx } from './cx';

const GRUPOS: { paso: CampoObservable['paso']; titulo: string }[] = [
  { paso: 'datos', titulo: 'Datos' },
  { paso: 'participantes', titulo: 'Participantes' },
  { paso: 'documentos', titulo: 'Documentos' },
];

/**
 * Al observar: los campos de la solicitud, agrupados por el paso del formulario donde se
 * corrigen, para marcar uno o varios. El estudiante los vera resaltados y «Corregir» lo
 * llevara al paso del primero.
 */
export function MarcarCampos({
  campos,
  marcados,
  onCambiar,
  error,
}: {
  campos: CampoObservable[];
  marcados: string[];
  onCambiar: (marcados: string[]) => void;
  error?: string | undefined;
}) {
  const alternar = (clave: string, si: boolean) => {
    // Siempre en el orden del formulario, para que la firma no dependa del orden del clic.
    const nuevos = new Set(marcados);
    if (si) nuevos.add(clave);
    else nuevos.delete(clave);
    onCambiar(campos.map((c) => c.clave).filter((c) => nuevos.has(c)));
  };
  return (
    <fieldset
      aria-describedby={error ? 'error-marcar-campos' : undefined}
      className="flex min-w-0 flex-col gap-3"
    >
      <legend className="mb-2 text-[14px] font-medium">
        Qué debe corregir{' '}
        <span className="font-normal text-texto-2">
          ({marcados.length === 0 ? 'marca uno o varios' : `${marcados.length} marcados`})
        </span>
      </legend>
      {GRUPOS.map(({ paso, titulo }) => {
        const delPaso = campos.filter((c) => c.paso === paso);
        if (delPaso.length === 0) return null;
        return (
          <div key={paso} className="flex flex-col gap-1.5">
            <p className="font-cifra text-[11px] tracking-[0.08em] text-texto-2 uppercase">
              {titulo}
            </p>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {delPaso.map((c) => (
                <Casilla
                  key={c.clave}
                  texto={c.etiqueta}
                  checked={marcados.includes(c.clave)}
                  onChange={(e) => {
                    alternar(c.clave, e.target.checked);
                  }}
                  className={cx(
                    'has-[:checked]:border-observado/60 has-[:checked]:bg-observado/8',
                    error && 'border-rechazado/50',
                  )}
                />
              ))}
            </div>
          </div>
        );
      })}
      {error && (
        <p id="error-marcar-campos" className="flex items-start gap-1.5 text-[13px] text-rechazado">
          <AlertCircle aria-hidden className="mt-px size-4 shrink-0" />
          {error}
        </p>
      )}
    </fieldset>
  );
}
