import { ESCUELA } from '@convoca/compartido';
import { cx } from '../ui/cx';
import { Logos } from './Marca';

/** Pie con los datos de la EFPISC: logos en blanco, nombre completo, facultad y ciudad. */
export function Pie({ className }: { className?: string }) {
  return (
    <footer
      className={cx(
        'flex flex-col gap-4 border-t border-borde pt-6 text-[13px] text-texto-2 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <div className="flex items-start gap-4">
        <Logos alto={40} blanco diferido className="opacity-80" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="font-medium text-texto">{ESCUELA.nombre}</p>
          <p>
            {ESCUELA.facultad} · {ESCUELA.universidad}
          </p>
          <p>{ESCUELA.ciudad}</p>
        </div>
      </div>
      <div className="flex flex-col gap-0.5 sm:items-end sm:text-right">
        <p className="font-titulo text-[15px] font-semibold text-texto">Convoca</p>
        <p>Convocatorias y trámites de la {ESCUELA.sigla}</p>
        <a
          href={ESCUELA.web}
          className="inline-flex min-h-11 items-center font-cifra text-[12px] underline decoration-borde-fuerte underline-offset-4 hover:text-texto sm:min-h-0"
        >
          undac.edu.pe
        </a>
      </div>
    </footer>
  );
}
