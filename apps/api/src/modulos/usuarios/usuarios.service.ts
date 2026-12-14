import { randomBytes } from 'node:crypto';
import type { RolUsuario } from '@convoca/compartido';
import { fechaLima } from '../../dominio/tiempo-lima.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { hashPassword } from '../../lib/password.js';
import { prisma, transaccion } from '../../lib/prisma.js';
import type {
  BuscarUsuariosQuery,
  CrearPersonal,
  EditarUsuario,
  ListarUsuariosQuery,
  PersonaBuscada,
  PersonalCreado,
  UsuarioAdmin,
} from './usuarios.schema.js';
import { enviarBienvenida } from '../cuentas/cuentas.service.js';
import { cerradoEnDemo } from '../../lib/demo.js';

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

// ---------------------------------------------------------------------------
// Administracion (ADMIN): el personal no se registra solo, lo crea el admin
// ---------------------------------------------------------------------------

const hoyLima = (): Date => new Date(`${fechaLima(new Date())}T00:00:00Z`);

function vigentesHoy(hoy: Date): Prisma.RolAsignadoWhereInput {
  return {
    vigenteDesde: { lte: hoy },
    OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: hoy } }],
  };
}

const camposAdmin = (hoy: Date) =>
  ({
    id: true,
    nombres: true,
    apellidos: true,
    email: true,
    activo: true,
    roles: { where: vigentesHoy(hoy), select: { rol: true }, orderBy: { rol: 'asc' } },
    padron: { select: { id: true } },
  }) as const;

type FilaAdmin = Prisma.UsuarioGetPayload<{ select: ReturnType<typeof camposAdmin> }>;

const aUsuarioAdmin = ({ roles, padron, ...u }: FilaAdmin): UsuarioAdmin => ({
  ...u,
  roles: [...new Set(roles.map((r) => r.rol))],
  enPadron: padron !== null,
});

export async function listarUsuariosAdmin({
  q,
  rol,
  alcance,
}: ListarUsuariosQuery): Promise<UsuarioAdmin[]> {
  const hoy = hoyLima();
  const condiciones: Prisma.UsuarioWhereInput[] = [];
  const deEstudiante = { rol: 'ESTUDIANTE', ...vigentesHoy(hoy) } as const;
  if (rol) condiciones.push({ roles: { some: { rol, ...vigentesHoy(hoy) } } });
  else if (alcance === 'estudiantes') condiciones.push({ roles: { some: deEstudiante } });
  else if (alcance === 'personal') {
    // Personal: algun rol vigente que no es ESTUDIANTE, o ninguno (alguien a quien se le
    // quitaron todos los roles sigue apareciendo para devolverle uno).
    condiciones.push({
      OR: [
        { roles: { some: { rol: { not: 'ESTUDIANTE' }, ...vigentesHoy(hoy) } } },
        { roles: { none: vigentesHoy(hoy) } },
      ],
    });
  }
  for (const palabra of (q ?? '').split(/\s+/).filter(Boolean)) {
    condiciones.push({
      OR: [
        { nombres: { contains: palabra, mode: 'insensitive' } },
        { apellidos: { contains: palabra, mode: 'insensitive' } },
        { email: { contains: palabra.toLowerCase() } },
      ],
    });
  }
  const filas = await prisma.usuario.findMany({
    where: { AND: condiciones },
    orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }, { id: 'asc' }],
    take: 300,
    select: camposAdmin(hoy),
  });
  return filas.map(aUsuarioAdmin);
}

/**
 * Crea una cuenta de personal con un rol. La contrasena no la pone el admin: la cuenta nace
 * con una contrasena aleatoria que nadie conoce, y la persona elige la suya con «Olvidé mi
 * contraseña» (le llega un codigo a su correo).
 */
export async function crearPersonal(datos: CrearPersonal): Promise<PersonalCreado> {
  cerradoEnDemo(
    'En la demo no se crean cuentas: no sale el correo de bienvenida para elegir la contraseña.',
  );
  const hoy = hoyLima();
  const delPadron = await prisma.padronEstudiante.findUnique({
    where: { correo: datos.email },
    select: { id: true },
  });
  if (delPadron) {
    throw AppError.conflicto(
      'Ese correo es de un estudiante del padrón: crea su cuenta él mismo desde «Crear cuenta».',
    );
  }
  let usuario;
  try {
    usuario = await prisma.usuario.create({
      data: {
        email: datos.email,
        nombres: datos.nombres,
        apellidos: datos.apellidos,
        // Inservible a proposito: la persona elige la suya con el codigo de bienvenida.
        passwordHash: await hashPassword(randomBytes(32).toString('base64url')),
        activo: true,
        roles: { create: { rol: datos.rol, vigenteDesde: hoy } },
      },
      select: camposAdmin(hoy),
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw AppError.conflicto('Ya hay una cuenta con ese correo');
    }
    throw error;
  }
  // Despues de crearla (fuera de una transaccion: el correo no se deshace).
  const bienvenidaEnviada = await enviarBienvenida({
    email: usuario.email,
    nombres: usuario.nombres,
    rol: datos.rol,
  });
  return { ...aUsuarioAdmin(usuario), bienvenidaEnviada };
}

/**
 * Agrega o quita un rol de personal (el rol ESTUDIANTE viene del padron) o activa / desactiva
 * la cuenta. Quitar un rol lo cierra ayer, asi su historial se conserva. El admin no puede
 * quitarse a si mismo el rol ADMIN ni desactivar su propia cuenta.
 */
export async function editarUsuario(
  id: number,
  cambio: EditarUsuario,
  actor: { id: number },
): Promise<UsuarioAdmin> {
  const hoy = hoyLima();
  const ayer = new Date(hoy.getTime() - 86_400_000);
  if (id === actor.id && (cambio.quitarRol === 'ADMIN' || cambio.activo === false)) {
    throw AppError.conflicto('No puedes quitarte el rol de administrador ni desactivar tu cuenta');
  }
  await transaccion(async (tx) => {
    const usuario = await tx.usuario.findUnique({
      where: { id },
      select: { activo: true, padron: { select: { estado: true } } },
    });
    if (!usuario) throw AppError.noEncontrado('Usuario no encontrado');

    if (cambio.agregarRol) {
      const vigente = await tx.rolAsignado.count({
        where: { usuarioId: id, rol: cambio.agregarRol, ...vigentesHoy(hoy) },
      });
      if (vigente > 0) throw AppError.conflicto('Ya tiene ese rol');
      await tx.rolAsignado.upsert({
        where: {
          usuarioId_rol_vigenteDesde: { usuarioId: id, rol: cambio.agregarRol, vigenteDesde: hoy },
        },
        create: { usuarioId: id, rol: cambio.agregarRol, vigenteDesde: hoy },
        update: { vigenteHasta: null },
      });
    }
    if (cambio.quitarRol) {
      const vigentes = await tx.rolAsignado.findMany({
        where: { usuarioId: id, rol: cambio.quitarRol, ...vigentesHoy(hoy) },
        select: { vigenteDesde: true },
      });
      if (vigentes.length === 0) throw AppError.conflicto('No tiene ese rol');
      for (const { vigenteDesde } of vigentes) {
        const clave = {
          usuarioId_rol_vigenteDesde: { usuarioId: id, rol: cambio.quitarRol, vigenteDesde },
        };
        // Asignado hoy mismo: no llego a valer ningun dia completo, se borra.
        if (vigenteDesde >= hoy) await tx.rolAsignado.delete({ where: clave });
        else await tx.rolAsignado.update({ where: clave, data: { vigenteHasta: ayer } });
      }
    }
    if (cambio.activo !== undefined) {
      if (cambio.activo && usuario.padron?.estado === 'RETIRADO') {
        throw AppError.conflicto('Está retirado del padrón: reincorpóralo desde el padrón');
      }
      await tx.usuario.update({ where: { id }, data: { activo: cambio.activo } });
      if (!cambio.activo) {
        await tx.tokenRefresh.updateMany({
          where: { usuarioId: id, revocadoEn: null },
          data: { revocadoEn: new Date() },
        });
      }
    }
  });
  const fila = await prisma.usuario.findUniqueOrThrow({ where: { id }, select: camposAdmin(hoy) });
  return aUsuarioAdmin(fila);
}
