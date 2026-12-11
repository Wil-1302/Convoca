import type { RolUsuario } from '@convoca/compartido';
import { CalendarDays, FileText, Gauge, Inbox, type LucideIcon } from 'lucide-react';

export interface ItemNavegacion {
  a: string;
  texto: string;
  icono: LucideIcon;
  /** Solo para quien tiene alguno de estos roles; sin roles, para todos. */
  roles?: RolUsuario[];
}

/** Quienes firman pasos de una cadena (y DIRECTOR, que ademas verifica eventos). */
export const ROLES_FIRMANTES: RolUsuario[] = [
  'DOCENTE',
  'TUTOR',
  'DIRECTOR',
  'DECANO',
  'SECRETARIA',
];

export const NAVEGACION: ItemNavegacion[] = [
  { a: '/', texto: 'Inicio', icono: Gauge },
  { a: '/cartelera', texto: 'Cartelera', icono: CalendarDays },
  { a: '/tramites', texto: 'Mis trámites', icono: FileText },
  { a: '/bandeja', texto: 'Bandeja', icono: Inbox, roles: ROLES_FIRMANTES },
];
