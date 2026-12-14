import type { Ranking as DatosRanking } from '@convoca/compartido';
import { Trophy } from 'lucide-react';
import { porcentaje } from '../../utils/formato';
import { Vacio } from '../Vacio';
import { cx } from '../cx';
import { BarraH } from './BarraH';
import { Pieza } from './Pieza';

/**
 * Ranking amistoso entre promociones (nunca entre personas): que parte de cada promocion
 * fue a algun evento este semestre. La promocion propia se resalta.
 */
export function PiezaRanking({
  ranking,
  id = 'pieza-ranking',
  ancha = false,
}: {
  ranking: DatosRanking;
  id?: string;
  /** Ocupa toda la fila: las promociones van en dos columnas. */
  ancha?: boolean;
}) {
  // Las seis primeras y, si quedo mas abajo, la promocion propia con su puesto real.
  const puestos = ranking.filas.map((f, i) => ({ ...f, puesto: i + 1 }));
  const filas = puestos.slice(0, 6);
  const propia = puestos.find((f) => f.promocion === ranking.miPromocion);
  if (propia && propia.puesto > 6) filas.push(propia);
  const algunaParticipo = filas.some((f) => f.participantes > 0);
  return (
    <Pieza
      id={id}
      etiqueta={`Promociones · ${ranking.semestre ?? 'sin semestre'}`}
      accesorio={<Trophy aria-hidden className="size-4 text-texto-3" />}
      frase="Qué parte de cada promoción fue a un evento con permiso este semestre."
    >
      {!algunaParticipo ? (
        <Vacio
          ilustracion="cumbre"
          titulo="Todavía nadie abre la temporada"
          className="border-borde py-6"
        >
          Cuando se apruebe el primer permiso para un evento, tu promoción puede ir primero.
        </Vacio>
      ) : (
        <ol className={cx('grid gap-3', ancha && 'md:grid-cols-2 md:gap-x-10')}>
          {filas.map((f) => {
            const mia = f.promocion === ranking.miPromocion;
            return (
              <li key={f.promocion} className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[14px]">
                  <span
                    className={cx(
                      'flex items-baseline gap-2 whitespace-nowrap',
                      mia && 'font-semibold',
                    )}
                  >
                    <span className="w-5 font-cifra text-[12px] text-texto-2 tabular-nums">
                      {f.puesto}
                    </span>
                    Promoción {f.promocion}
                    {mia && (
                      <span className="rounded-chip border border-apoyo/50 px-1.5 text-[11px] leading-5 font-semibold text-apoyo">
                        La tuya
                      </span>
                    )}
                  </span>
                  <span className="font-cifra text-[13px] whitespace-nowrap text-texto-2 tabular-nums">
                    {porcentaje(f.participantes, f.estudiantes)}
                    <span className="text-texto-3">
                      {' '}
                      · {f.participantes}/{f.estudiantes}
                    </span>
                  </span>
                </div>
                <BarraH
                  fraccion={f.estudiantes === 0 ? 0 : f.participantes / f.estudiantes}
                  resaltada={mia}
                />
              </li>
            );
          })}
        </ol>
      )}
    </Pieza>
  );
}
