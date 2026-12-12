/** Nombres y colores de los catalogos para la web (eventos y roles). */
import type { ModalidadEvento, RolUsuario, TipoEvento } from '@convoca/compartido';

export const MODALIDADES: Record<ModalidadEvento, { texto: string; franja: string }> = {
  PRESENCIAL: { texto: 'Presencial', franja: 'bg-presencial' },
  VIRTUAL: { texto: 'Virtual', franja: 'bg-virtual' },
  HIBRIDO: { texto: 'Híbrido', franja: 'bg-hibrido' },
};

export const TIPOS_EVENTO: Record<TipoEvento, string> = {
  HACKATON: 'Hackatón',
  CONGRESO: 'Congreso',
  CONCURSO: 'Concurso',
  BECA: 'Beca',
  TALLER: 'Taller',
  FERIA: 'Feria',
  OTRO: 'Convocatoria',
};

/** Nombre de cada rol para mostrar. */
export const NOMBRES_ROL: Record<RolUsuario, string> = {
  ESTUDIANTE: 'Estudiante',
  DOCENTE: 'Docente',
  TUTOR: 'Tutor',
  SECRETARIA: 'Secretaría',
  DIRECTOR: 'Director',
  DECANO: 'Decano',
  PROMOTOR: 'Promotor',
  ADMIN: 'Administrador',
};
