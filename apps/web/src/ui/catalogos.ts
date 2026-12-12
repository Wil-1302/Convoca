/** Nombres y colores de los catalogos para la web (eventos y roles). */
import {
  NOMBRES_MODALIDAD,
  NOMBRES_TIPO_EVENTO,
  type ModalidadEvento,
  type TipoEvento,
} from '@convoca/compartido';

export const MODALIDADES: Record<ModalidadEvento, { texto: string; franja: string }> = {
  PRESENCIAL: { texto: NOMBRES_MODALIDAD.PRESENCIAL, franja: 'bg-presencial' },
  VIRTUAL: { texto: NOMBRES_MODALIDAD.VIRTUAL, franja: 'bg-virtual' },
  HIBRIDO: { texto: NOMBRES_MODALIDAD.HIBRIDO, franja: 'bg-hibrido' },
};

export const TIPOS_EVENTO: Record<TipoEvento, string> = NOMBRES_TIPO_EVENTO;
