import type { RolUsuario } from '@convoca/compartido';
import {
  CalendarRange,
  CalendarDays,
  FileText,
  Gauge,
  Inbox,
  Mail,
  UsersRound,
  ListChecks,
  type LucideIcon,
} from 'lucide-react';

export interface ItemNavegacion {
  a: string;
  texto: string;
  icono: LucideIcon;
  /** Solo para quien tiene alguno de estos roles; sin roles, para todos. */
  roles?: RolUsuario[];
  /** Solo en la barra lateral: la navegacion inferior del movil no pasa de cinco destinos. */
  soloLateral?: boolean;
  /** Lo que espera a quien entra (la bandeja: lo que tiene que firmar). */
  cuenta?: number;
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
  { a: '/admin/padron', texto: 'Padrón', icono: ListChecks, roles: ['ADMIN', 'DIRECTOR'] },
  { a: '/admin/usuarios', texto: 'Cuentas', icono: UsersRound, roles: ['ADMIN'] },
  {
    a: '/admin/correo',
    texto: 'Correo',
    icono: Mail,
    roles: ['ADMIN'],
    soloLateral: true,
  },
  {
    a: '/admin/periodos',
    texto: 'Periodos',
    icono: CalendarRange,
    roles: ['ADMIN', 'DIRECTOR'],
    soloLateral: true,
  },
];
