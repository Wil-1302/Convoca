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
import { TONOS_CHIP, clasesChip, type Tono } from './clases';
import { cx } from './cx';

type Estado = EstadoSolicitud | EstadoEvento;

/** Siempre color + icono + texto: el color nunca va solo. */
const ESTADOS: Record<Estado, { texto: string; icono: LucideIcon; tono: Tono }> = {
  BORRADOR: { texto: 'Borrador', icono: FilePen, tono: 'revision' },
  ENVIADA: { texto: 'Enviado', icono: Send, tono: 'revision' },
  EN_REVISION: { texto: 'En revisión', icono: Clock3, tono: 'revision' },
  OBSERVADA: { texto: 'Observado', icono: MessageSquareWarning, tono: 'observado' },
  RECHAZADA: { texto: 'Rechazado', icono: XCircle, tono: 'rechazado' },
  APROBADA: { texto: 'Aprobado', icono: CheckCircle2, tono: 'aprobado' },
  EN_CURSO: { texto: 'En curso', icono: PlayCircle, tono: 'apoyo' },
  CERRADA: { texto: 'Cerrado', icono: Archive, tono: 'revision' },
  PENDIENTE: { texto: 'Por verificar', icono: Hourglass, tono: 'observado' },
  VERIFICADO: { texto: 'Verificado', icono: BadgeCheck, tono: 'aprobado' },
  RECHAZADO: { texto: 'Rechazado', icono: XCircle, tono: 'rechazado' },
  ARCHIVADO: { texto: 'Archivado', icono: Archive, tono: 'revision' },
};

export function EstadoChip({ estado, className }: { estado: Estado; className?: string }) {
  const { texto, icono: Icono, tono } = ESTADOS[estado];
  return (
    <span className={cx(clasesChip(tono), className)}>
      <Icono aria-hidden className={cx('size-4', TONOS_CHIP[tono].icono)} strokeWidth={2.25} />
      {texto}
    </span>
  );
}
