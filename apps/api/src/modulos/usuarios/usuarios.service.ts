import type { RolUsuario } from '@convoca/compartido';
import { fechaLima } from '../../dominio/tiempo-lima.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { hashPassword } from '../../lib/password.js';
import { prisma, transaccion } from '../../lib/prisma.js';
import { revocarSesionesDe } from '../auth/auth.service.js';
import { vincularConPadron } from '../cuentas/cuentas.service.js';
import type {
  BuscarUsuariosQuery,
  CuentaPendiente,
  CrearPersonal,
  EditarUsuario,
  ListarUsuariosQuery,
  PersonaBuscada,
  PersonalCreado,
  UsuarioAdmin,
} from './usuarios.schema.js';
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
  // Las pendientes de aprobacion van aparte (listarPendientes).
  const condiciones: Prisma.UsuarioWhereInput[] = [{ pendienteAprobacion: false }];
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
 * Crea una cuenta de personal con sus roles y la contrasena que le asigno el admin. No sale
 * ningun correo: el admin se la da en persona y la cuenta nace obligada a cambiarla al entrar
 * (`debeCambiarContrasena`). Si su correo esta en el padron como docente todavia sin cuenta,
 * esa fila queda REGISTRADO con esta cuenta (un docente que ademas es director: una sola
 * cuenta). Un correo de estudiante del padron no: el estudiante crea la suya.
 */
export async function crearPersonal(datos: CrearPersonal): Promise<PersonalCreado> {
  cerradoEnDemo('En la demo no se crean cuentas: entra con una de las cuentas de prueba.');
  const hoy = hoyLima();
  const passwordHash = await hashPassword(datos.password);
  try {
    const id = await transaccion(async (tx) => {
      const delPadron = await tx.padronEstudiante.findUnique({
        where: { correo: datos.email },
        select: { id: true, tipo: true, estado: true },
      });
      if (delPadron?.tipo === 'ESTUDIANTE') {
        throw AppError.conflicto(
          'Ese correo es de un estudiante del padrón: crea su cuenta él mismo desde «Crear cuenta».',
        );
      }
      if (delPadron && delPadron.estado !== 'PENDIENTE') {
        throw AppError.conflicto(
          delPadron.estado === 'RETIRADO'
            ? 'Ese docente está retirado del padrón: reincorpóralo antes de crear su cuenta.'
            : 'Ya hay una cuenta con ese correo',
        );
      }
      const usuario = await tx.usuario.create({
        data: {
          email: datos.email,
          nombres: datos.nombres,
          apellidos: datos.apellidos,
          passwordHash,
          debeCambiarContrasena: true,
          activo: true,
          roles: { create: datos.roles.map((rol) => ({ rol, vigenteDesde: hoy })) },
        },
        select: { id: true },
      });
      if (delPadron) {
        // Condicion en el WHERE: si el docente se registro solo en este instante, no se pisa.
        const { count } = await tx.padronEstudiante.updateMany({
          where: { id: delPadron.id, estado: 'PENDIENTE' },
          data: { estado: 'REGISTRADO', usuarioId: usuario.id },
        });
        if (count === 0) throw AppError.conflicto('Ya hay una cuenta con ese correo');
      }
      return usuario.id;
    });
    const fila = await prisma.usuario.findUniqueOrThrow({
      where: { id },
      select: camposAdmin(hoy),
    });
    return aUsuarioAdmin(fila);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw AppError.conflicto('Ya hay una cuenta con ese correo');
    }
    throw error;
  }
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
      select: { activo: true, pendienteAprobacion: true, padron: { select: { estado: true } } },
    });
    if (!usuario) throw AppError.noEncontrado('Usuario no encontrado');
    if (usuario.pendienteAprobacion) throw pendienteSinDecidir();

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

// ---------------------------------------------------------------------------
// Cuentas pendientes (registro sin correo) y contrasenas restablecidas por el ADMIN
// ---------------------------------------------------------------------------

const pendienteSinDecidir = (): AppError =>
  AppError.conflicto('Esa cuenta está pendiente de aprobación: apruébala o recházala primero');

/** Las cuentas que pidieron estudiantes y docentes del padron sin correo, la mas antigua primero. */
export async function listarPendientes(): Promise<CuentaPendiente[]> {
  const cuentas = await prisma.usuario.findMany({
    where: { pendienteAprobacion: true },
    orderBy: { creadoEn: 'asc' },
    take: 500,
    select: {
      id: true,
      nombres: true,
      apellidos: true,
      email: true,
      ciclo: true,
      creadoEn: true,
    },
  });
  const padron = await prisma.padronEstudiante.findMany({
    where: { correo: { in: cuentas.map((c) => c.email) } },
    select: { correo: true, tipo: true, anioIngreso: true },
  });
  const porCorreo = new Map(padron.map((f) => [f.correo, f]));
  return cuentas.map(({ creadoEn, ...c }) => {
    const fila = porCorreo.get(c.email);
    return {
      ...c,
      tipo: fila?.tipo ?? 'ESTUDIANTE',
      anioIngreso: fila?.anioIngreso ?? null,
      pedidaEn: creadoEn.toISOString(),
    };
  });
}

/** La cuenta pendiente con ese id, dentro de la transaccion (404 si no hay ninguna asi). */
async function pendiente(tx: Prisma.TransactionClient, id: number) {
  const cuenta = await tx.usuario.findUnique({
    where: { id },
    select: { email: true, pendienteAprobacion: true },
  });
  if (!cuenta?.pendienteAprobacion) {
    throw AppError.noEncontrado('No hay una cuenta pendiente con ese número');
  }
  return cuenta;
}

/**
 * Aprueba una cuenta pendiente: queda activa, su fila del padron pasa a REGISTRADO y le
 * llegan las solicitudes en las que ya figuraba.
 */
export async function aprobarCuenta(id: number): Promise<UsuarioAdmin> {
  await transaccion(async (tx) => {
    const cuenta = await pendiente(tx, id);
    const fila = await tx.padronEstudiante.findUnique({
      where: { correo: cuenta.email },
      select: { id: true, estado: true },
    });
    if (fila?.estado !== 'PENDIENTE') {
      throw AppError.conflicto(
        'Esa persona ya no está pendiente en el padrón (la retiraron o ya tiene cuenta): recházala.',
      );
    }
    await tx.usuario.update({
      where: { id },
      data: { activo: true, pendienteAprobacion: false },
    });
    await vincularConPadron(tx, fila.id, id);
  });
  const fila = await prisma.usuario.findUniqueOrThrow({
    where: { id },
    select: camposAdmin(hoyLima()),
  });
  return aUsuarioAdmin(fila);
}

/**
 * Rechaza una cuenta pendiente: se borra (nunca entro ni hizo nada) y su correo queda libre
 * para volver a registrarse.
 */
export async function rechazarCuenta(id: number): Promise<{ rechazada: true }> {
  await transaccion(async (tx) => {
    await pendiente(tx, id);
    await tx.rolAsignado.deleteMany({ where: { usuarioId: id } });
    await tx.usuario.delete({ where: { id } });
  });
  return { rechazada: true };
}

/**
 * El ADMIN le pone a una cuenta una contrasena temporal (la escribe o la genera la web y se
 * muestra una sola vez): cierra sus sesiones y al entrar tiene que cambiarla. La suya la
 * cambia cada quien desde «Mi cuenta».
 */
export async function restablecerContrasena(
  id: number,
  password: string,
  actor: { id: number },
): Promise<UsuarioAdmin> {
  const passwordHash = await hashPassword(password);
  await transaccion(async (tx) => {
    const cuenta = await tx.usuario.findUnique({
      where: { id },
      select: { pendienteAprobacion: true },
    });
    if (!cuenta) throw AppError.noEncontrado('Usuario no encontrado');
    if (id === actor.id) {
      throw AppError.prohibido('Tu contraseña la cambias tú desde «Mi cuenta»');
    }
    if (cuenta.pendienteAprobacion) throw pendienteSinDecidir();
    await tx.usuario.update({
      where: { id },
      data: { passwordHash, debeCambiarContrasena: true },
    });
  });
  await revocarSesionesDe(id);
  const fila = await prisma.usuario.findUniqueOrThrow({
    where: { id },
    select: camposAdmin(hoyLima()),
  });
  return aUsuarioAdmin(fila);
}
