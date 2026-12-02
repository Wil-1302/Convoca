import type { EstadoEvento, EstadoSolicitud } from '@convoca/compartido';
import {
  Archive,
  BadgeCheck,
  CheckCircle2,
  Clock3,
  FilePen,
  Hourglass,
  MessageSquareWarning,
  PlayCircle,
  Send,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { cx } from './cx';

type Estado = EstadoSolicitud | EstadoEvento;
type Tono = 'aprobado' | 'observado' | 'rechazado' | 'revision' | 'apoyo';

/** Siempre color + icono + texto: el color nunca va solo. */
const ESTADOS: Record<Estado, { texto: string; icono: LucideIcon; tono: Tono }> = {
  BORRADOR: { texto: 'Borrador', icono: FilePen, tono: 'revision' },
  ENVIADA: { texto: 'Enviada', icono: Send, tono: 'revision' },
  EN_REVISION: { texto: 'En revisión', icono: Clock3, tono: 'revision' },
  OBSERVADA: { texto: 'Observada', icono: MessageSquareWarning, tono: 'observado' },
  RECHAZADA: { texto: 'Rechazada', icono: XCircle, tono: 'rechazado' },
  APROBADA: { texto: 'Aprobada', icono: CheckCircle2, tono: 'aprobado' },
  EN_CURSO: { texto: 'En curso', icono: PlayCircle, tono: 'apoyo' },
  CERRADA: { texto: 'Cerrada', icono: Archive, tono: 'revision' },
  PENDIENTE: { texto: 'Por verificar', icono: Hourglass, tono: 'observado' },
  VERIFICADO: { texto: 'Verificado', icono: BadgeCheck, tono: 'aprobado' },
  RECHAZADO: { texto: 'Rechazado', icono: XCircle, tono: 'rechazado' },
  ARCHIVADO: { texto: 'Archivado', icono: Archive, tono: 'revision' },
};

// El texto va en tinta (contraste AA sobre el fondo tenido); el icono y el borde llevan el color.
const TONOS: Record<Tono, { caja: string; icono: string }> = {
  aprobado: { caja: 'bg-aprobado/10 border-aprobado/30', icono: 'text-aprobado' },
  observado: { caja: 'bg-observado/10 border-observado/35', icono: 'text-observado' },
  rechazado: { caja: 'bg-rechazado/10 border-rechazado/30', icono: 'text-rechazado' },
  revision: { caja: 'bg-tinta/6 border-tinta/15', icono: 'text-tinta/60' },
  apoyo: { caja: 'bg-apoyo/10 border-apoyo/30', icono: 'text-apoyo' },
};

export function EstadoChip({ estado, className }: { estado: Estado; className?: string }) {
  const { texto, icono: Icono, tono } = ESTADOS[estado];
  return (
    <span
      className={cx(
        'inline-flex h-7 w-fit items-center gap-1.5 rounded-chip border px-2 text-[13px] font-medium whitespace-nowrap text-tinta',
        TONOS[tono].caja,
        className,
      )}
    >
      <Icono aria-hidden className={cx('size-4', TONOS[tono].icono)} strokeWidth={2.25} />
      {texto}
    </span>
  );
}
