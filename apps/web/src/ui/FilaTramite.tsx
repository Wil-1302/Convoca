import type { SolicitudResumen } from '@convoca/compartido';
import { ChevronRight, MessageSquareWarning } from 'lucide-react';
import { Link } from 'react-router-dom';
import { haceCuanto } from '../utils/formato';
import { cx } from './cx';
import { EstadoChip } from './EstadoChip';
import { MiniLinea } from './mando/MiniLinea';

/**
 * Un tramite en Mis tramites: codigo, que es, en que paso va (en palabras), su EstadoChip y la
 * cadena en miniatura. `resaltada` para la OBSERVADA: lo unico que depende del estudiante.
 */
export function FilaTramite({
  solicitud: s,
  enQueVa,
  resaltada = false,
}: {
  solicitud: SolicitudResumen;
  /** La frase de en que va ("La revisa Tutor"). */
  enQueVa: string;
  resaltada?: boolean;
}) {
  return (
    <Link
      to={`/tramites/${s.id}`}
      className={cx(
        'group se-eleva flex items-center gap-3 rounded-tarjeta border p-3 sm:p-4',
        resaltada
          ? 'border-observado/60 bg-observado/8 hover:border-observado'
          : 'border-borde bg-superficie hover:border-borde-fuerte',
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="font-cifra text-[12px] tracking-[0.04em] text-texto-2">{s.codigo}</p>
        <h3 className="text-[17px]">
          {s.tipo.nombre}
          {s.evento && <span className="font-normal text-texto-2"> · {s.evento.titulo}</span>}
        </h3>
        <p
          className={cx(
            'flex items-center gap-1.5 text-[14px]',
            resaltada ? 'font-medium text-texto' : 'text-texto-2',
          )}
        >
          {resaltada && (
            <MessageSquareWarning aria-hidden className="size-4 shrink-0 text-observado" />
          )}
          {enQueVa}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
          <EstadoChip estado={s.estado} />
          {s.pasos.length > 0 && s.estado !== 'BORRADOR' && <MiniLinea pasos={s.pasos} />}
          <span className="text-[13px] text-texto-2">
            Actualizada {haceCuanto(s.actualizadaEn)}
          </span>
        </div>
      </div>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-texto-3 group-hover:text-texto" />
    </Link>
  );
}
