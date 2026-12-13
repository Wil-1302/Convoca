import { NOMBRES_ROL, type TipoTramiteCatalogo } from '@convoca/compartido';
import { ChevronRight, Clock3, FileText, PenLine, Users } from 'lucide-react';
import { tiempoTipico } from '../utils/formato';
import { cx } from './cx';

/**
 * Un tipo de tramite para elegir: para que sirve, que documentos pide, quien firma (en
 * orden) y cuanto suele tardar de verdad (promedio de los aprobados; sin datos, no se dice).
 */
export function TarjetaTipoTramite({
  tipo,
  ocupado = false,
  onElegir,
}: {
  tipo: TipoTramiteCatalogo;
  ocupado?: boolean;
  onElegir: () => void;
}) {
  const documentos = tipo.esquemaCampos.filter((c) => c.tipo === 'archivo');
  const firmantes = [...tipo.pasos].sort((a, b) => a.orden - b.orden);
  return (
    <button
      type="button"
      disabled={ocupado}
      onClick={onElegir}
      className={cx(
        'group se-eleva flex h-full w-full flex-col gap-3 rounded-tarjeta border border-borde bg-superficie p-4 text-left',
        'hover:border-borde-fuerte disabled:opacity-60',
      )}
    >
      <span className="flex items-start gap-3">
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="font-titulo text-[18px] leading-snug font-semibold">{tipo.nombre}</span>
          <span className="text-[14px] text-texto-2">{tipo.descripcion}</span>
        </span>
        <ChevronRight
          aria-hidden
          className="mt-1 size-5 shrink-0 text-texto-3 group-hover:text-texto"
        />
      </span>
      <span className="flex flex-col gap-2 border-t border-borde pt-3 text-[13px]">
        <span className="flex items-start gap-2">
          <FileText aria-hidden className="mt-0.5 size-4 shrink-0 text-texto-2" />
          <span>
            <span className="text-texto-2">Documentos: </span>
            {documentos.length === 0
              ? 'ninguno'
              : documentos.map((d) => d.etiqueta.toLowerCase()).join(', ')}
          </span>
        </span>
        <span className="flex items-start gap-2">
          <PenLine aria-hidden className="mt-0.5 size-4 shrink-0 text-texto-2" />
          <span>
            <span className="text-texto-2">Firman: </span>
            {firmantes.map((p) => NOMBRES_ROL[p.rolAprobador]).join(' → ')}
          </span>
        </span>
        {tipo.promedioHoras !== null && (
          <span className="flex items-center gap-2">
            <Clock3 aria-hidden className="size-4 shrink-0 text-texto-2" />
            <span>
              <span className="text-texto-2">Suele tardar </span>
              <span className="font-cifra">{tiempoTipico(tipo.promedioHoras)}</span>
            </span>
          </span>
        )}
        {tipo.esGrupal && (
          <span className="flex items-center gap-2 text-texto-2">
            <Users aria-hidden className="size-4 shrink-0" />
            Puede ser en grupo
          </span>
        )}
      </span>
    </button>
  );
}
