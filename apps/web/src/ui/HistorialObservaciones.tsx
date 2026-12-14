import { MessageSquareWarning, Send } from 'lucide-react';
import { fechaHora } from '../utils/formato';

export type EntradaHistorial =
  | {
      tipo: 'observacion';
      cuando: string;
      quien: string;
      /** Con que rol firmo ("Tutoría"). */
      rol: string;
      comentario: string | null;
      /** Etiquetas de los campos que marco. */
      campos: string[];
    }
  | { tipo: 'reenvio'; cuando: string };

/**
 * Las idas y vueltas de una solicitud: cada observacion (quien, que dijo, que marco) y cada
 * reenvio del estudiante con su hora exacta, en orden. Quien firma ve si ya se corrigio
 * antes y que se pidio.
 */
export function HistorialObservaciones({ entradas }: { entradas: EntradaHistorial[] }) {
  if (entradas.length === 0) {
    return (
      <p className="text-[14px] text-texto-2">
        Nadie lo observó todavía: es la primera vez que se revisa.
      </p>
    );
  }
  const ordenadas = [...entradas].sort(
    (a, b) => new Date(a.cuando).getTime() - new Date(b.cuando).getTime(),
  );
  return (
    <ol className="flex flex-col gap-3">
      {ordenadas.map((e, i) => (
        <li key={`${e.tipo}-${e.cuando}-${i}`} className="flex gap-3">
          {e.tipo === 'observacion' ? (
            <MessageSquareWarning aria-hidden className="mt-0.5 size-5 shrink-0 text-observado" />
          ) : (
            <Send aria-hidden className="mt-0.5 size-5 shrink-0 text-apoyo" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[14px]">
              {e.tipo === 'observacion' ? (
                <>
                  <span className="font-semibold text-observado">Observó</span>
                  <span className="text-texto-2">
                    {' '}
                    · {e.quien} ({e.rol})
                  </span>
                </>
              ) : (
                <span className="font-semibold">El estudiante corrigió y la reenvió</span>
              )}
            </p>
            <time dateTime={e.cuando} className="font-cifra text-[12px] text-texto-2">
              {fechaHora(e.cuando)}
            </time>
            {e.tipo === 'observacion' && e.comentario && (
              <p className="mt-1 text-[14px]">«{e.comentario}»</p>
            )}
            {e.tipo === 'observacion' && e.campos.length > 0 && (
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {e.campos.map((c) => (
                  <li
                    key={c}
                    className="rounded-chip border border-observado/40 bg-elevada px-2 py-0.5 text-[12px]"
                  >
                    {c}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
