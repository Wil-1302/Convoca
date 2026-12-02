import type { RolUsuario } from '@convoca/compartido';
import { fechaLima } from '../../dominio/tiempo-lima.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import type { BuscarUsuariosQuery, PersonaBuscada } from './usuarios.schema.js';

/**
 * Busqueda de personas para los formularios de tramite. Devuelve solo lo que el formulario
 * necesita mostrar (nombre y codigo de alumno), nunca correo ni telefono.
 */

const LIMITE = { DOCENTE: 50, ESTUDIANTE: 10 } as const;
const ROLES: Record<BuscarUsuariosQuery['rol'], RolUsuario[]> = {
  DOCENTE: ['DOCENTE', 'TUTOR'],
  ESTUDIANTE: ['ESTUDIANTE'],
};

export async function buscarUsuarios({ rol, q }: BuscarUsuariosQuery): Promise<PersonaBuscada[]> {
  const hoy = new Date(`${fechaLima(new Date())}T00:00:00Z`);
  const condiciones: Prisma.UsuarioWhereInput[] = [
    { activo: true },
    {
      roles: {
        some: {
          rol: { in: ROLES[rol] },
          vigenteDesde: { lte: hoy },
          OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: hoy } }],
        },
      },
    },
  ];
  for (const palabra of (q ?? '').split(/\s+/).filter(Boolean)) {
    condiciones.push({
      OR: [
        { nombres: { contains: palabra, mode: 'insensitive' } },
        { apellidos: { contains: palabra, mode: 'insensitive' } },
        { codigoAlumno: { startsWith: palabra, mode: 'insensitive' } },
      ],
    });
  }
  return prisma.usuario.findMany({
    where: { AND: condiciones },
    orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }, { id: 'asc' }],
    take: LIMITE[rol],
    select: { id: true, nombres: true, apellidos: true, codigoAlumno: true },
  });
}
