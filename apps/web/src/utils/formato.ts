import type { PerfilUsuario } from '../types';

export function nombreCompleto(perfil: PerfilUsuario): string {
  return `${perfil.nombres} ${perfil.apellidos}`;
}

export function hoyEnLima(): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'America/Lima',
  }).formatToParts(new Date());
  const valor = (tipo: Intl.DateTimeFormatPartTypes): string =>
    partes.find((parte) => parte.type === tipo)?.value ?? '';
  return `${valor('year')}-${valor('month')}-${valor('day')}`;
}

export function fecha(valor: string | null): string {
  return valor
    ? new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeZone: 'America/Lima' }).format(
        new Date(valor),
      )
    : 'Por confirmar';
}

export function valorCampo(valor: unknown): string {
  return typeof valor === 'string' || typeof valor === 'number' ? String(valor) : '';
}
