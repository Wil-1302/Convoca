import type { ClaseFila, EstadoPadron, RolUsuario } from '@convoca/compartido';
import { CLASES_FILA, ESTADOS_PADRON } from '@convoca/compartido';
import {
  AtSign,
  CircleAlert,
  CircleCheck,
  Copy,
  Hourglass,
  Plus,
  UserCheck,
  UserX,
  X,
  type LucideIcon,
} from 'lucide-react';
import { ROL_DE_PERSONA } from '@convoca/compartido';
import { TONOS_CHIP, clasesChip, type Tono } from './clases';
import { cx } from './cx';

/** Chips de cuentas y padron: como EstadoChip, siempre color + icono + texto. */

function Chip({
  tono,
  icono: Icono,
  texto,
  className,
}: {
  tono: Tono;
  icono: LucideIcon;
  texto: string;
  className?: string | undefined;
}) {
  return (
    <span className={cx(clasesChip(tono), className)}>
      <Icono aria-hidden className={cx('size-4', TONOS_CHIP[tono].icono)} strokeWidth={2.25} />
      {texto}
    </span>
  );
}

const PADRON: Record<EstadoPadron, { icono: LucideIcon; tono: Tono }> = {
  PENDIENTE: { icono: Hourglass, tono: 'revision' },
  REGISTRADO: { icono: UserCheck, tono: 'aprobado' },
  RETIRADO: { icono: UserX, tono: 'rechazado' },
};

/** Estado de un estudiante en el padron: sin cuenta, con cuenta o retirado. */
export function ChipPadron({ estado, className }: { estado: EstadoPadron; className?: string }) {
  return <Chip {...PADRON[estado]} texto={ESTADOS_PADRON[estado]} className={className} />;
}

const CLASES: Record<ClaseFila, { icono: LucideIcon; tono: Tono }> = {
  NUEVA: { icono: Plus, tono: 'apoyo' },
  EXISTENTE: { icono: CircleCheck, tono: 'revision' },
  CORREO_REPETIDO: { icono: Copy, tono: 'observado' },
  OTRO_DOMINIO: { icono: AtSign, tono: 'rechazado' },
  INCOMPLETA: { icono: CircleAlert, tono: 'rechazado' },
};

/** Como quedo una fila en la vista previa de una importacion. */
export function ChipClaseFila({ clase, className }: { clase: ClaseFila; className?: string }) {
  return <Chip {...CLASES[clase]} texto={CLASES_FILA[clase].texto} className={className} />;
}

/** Un rol vigente. Con onQuitar, lleva su boton para quitarlo (44 px de objetivo). */
export function ChipRol({
  rol,
  onQuitar,
  desactivado = false,
}: {
  rol: RolUsuario;
  onQuitar?: () => void;
  desactivado?: boolean;
}) {
  return (
    <span
      className={cx(
        'inline-flex h-7 items-center gap-1 rounded-chip border border-borde-fuerte bg-elevada pl-2 font-cifra text-[12px] tracking-[0.04em] uppercase',
        !onQuitar && 'pr-2',
      )}
    >
      {ROL_DE_PERSONA[rol]}
      {onQuitar && (
        <button
          type="button"
          onClick={onQuitar}
          disabled={desactivado}
          aria-label={`Quitar el rol ${ROL_DE_PERSONA[rol]}`}
          className="-my-2 inline-flex size-11 items-center justify-center rounded-chip text-texto-2 hover:text-texto disabled:text-texto-3"
        >
          <X aria-hidden className="size-3.5" />
        </button>
      )}
    </span>
  );
}
