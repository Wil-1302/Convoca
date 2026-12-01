import { randomBytes, randomUUID } from 'node:crypto';
import { AppError } from '../../lib/app-error.js';
import { obtenerContexto } from '../../lib/contexto.js';
import { hashPassword, verificarPassword } from '../../lib/password.js';
import { prisma, transaccion } from '../../lib/prisma.js';
import {
  DURACION_REFRESH_MS,
  firmarAccessToken,
  generarRefreshToken,
  hashToken,
} from '../../lib/tokens.js';
import type {
  Login,
  PerfilUsuario,
  RolVigente,
  SesionEmitida,
  UsuarioAutenticado,
} from './auth.schema.js';

// ---------------------------------------------------------------------------
// Roles vigentes
// ---------------------------------------------------------------------------

/**
 * Fecha de hoy en Lima como Date a medianoche UTC, que es como Prisma representa las
 * columnas DATE. Un rol vale desde vigente_desde hasta vigente_hasta inclusive.
 */
function hoyEnLima(): Date {
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
  return new Date(`${hoy}T00:00:00Z`);
}

async function consultarRolesVigentes(usuarioId: number): Promise<RolVigente[]> {
  const hoy = hoyEnLima();
  const filas = await prisma.rolAsignado.findMany({
    where: {
      usuarioId,
      vigenteDesde: { lte: hoy },
      OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: hoy } }],
    },
    orderBy: [{ rol: 'asc' }, { vigenteDesde: 'asc' }],
  });
  return filas.map((fila) => ({
    rol: fila.rol,
    vigenteDesde: fila.vigenteDesde.toISOString().slice(0, 10),
    vigenteHasta: fila.vigenteHasta?.toISOString().slice(0, 10) ?? null,
  }));
}

/** Para middleware/auth.ts: el usuario debe existir, estar activo; solo roles vigentes. */
export async function usuarioAutenticado(usuarioId: number): Promise<UsuarioAutenticado> {
  const usuario = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    select: { activo: true },
  });
  if (!usuario?.activo) throw AppError.noAutenticado('La cuenta no existe o esta desactivada');

  const roles = await consultarRolesVigentes(usuarioId);
  return { id: usuarioId, roles: [...new Set(roles.map((r) => r.rol))] };
}

export async function obtenerPerfil(usuarioId: number): Promise<PerfilUsuario> {
  const usuario = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    select: {
      id: true,
      nombres: true,
      apellidos: true,
      email: true,
      codigoAlumno: true,
      ciclo: true,
      telefono: true,
      fotoUrl: true,
    },
  });
  if (!usuario) throw AppError.noEncontrado('Usuario no encontrado');
  return { ...usuario, roles: await consultarRolesVigentes(usuarioId) };
}

// ---------------------------------------------------------------------------
// Sesion: login, refresh con rotacion, logout
// ---------------------------------------------------------------------------

const credencialesInvalidas = (): AppError =>
  new AppError(401, 'CREDENCIALES_INVALIDAS', 'Email o contrasena incorrectos');

const sesionInvalida = (): AppError =>
  new AppError(401, 'SESION_INVALIDA', 'La sesion no es valida: inicia sesion de nuevo');

// Si el email no existe igual se verifica contra un hash, para que el tiempo de
// respuesta no delate que cuentas existen.
const hashFicticio = hashPassword(randomBytes(16).toString('hex'));

/** Eventos de sesion que la auditoria por trigger no ve (tokens_refresh no se audita). */
async function auditarSesion(
  accion: 'LOGIN' | 'LOGOUT' | 'REFRESH_REUTILIZADO',
  usuarioId: number,
  despues?: { familia: string },
): Promise<void> {
  await prisma.auditoria.create({
    data: {
      usuarioId,
      accion,
      entidad: 'usuarios',
      entidadId: String(usuarioId),
      // Nunca tokens ni hashes de tokens: a lo sumo el id de la familia (sesion).
      ...(despues ? { despues } : {}),
      ip: obtenerContexto()?.ip ?? null,
    },
  });
}

async function emitirRefresh(usuarioId: number, familia: string): Promise<string> {
  const refreshToken = generarRefreshToken();
  await prisma.tokenRefresh.create({
    data: {
      usuarioId,
      familia,
      hash: hashToken(refreshToken),
      expiraEn: new Date(Date.now() + DURACION_REFRESH_MS),
    },
  });
  return refreshToken;
}

async function revocarFamilia(familia: string): Promise<void> {
  await prisma.tokenRefresh.updateMany({
    where: { familia, revocadoEn: null },
    data: { revocadoEn: new Date() },
  });
}

export async function iniciarSesion({
  email,
  password,
}: Login): Promise<SesionEmitida & { usuario: PerfilUsuario }> {
  const usuario = await prisma.usuario.findUnique({
    where: { email },
    select: { id: true, passwordHash: true, activo: true },
  });
  const valida = await verificarPassword(password, usuario?.passwordHash ?? (await hashFicticio));
  if (!usuario || !valida || !usuario.activo) throw credencialesInvalidas();

  const familia = randomUUID();
  const refreshToken = await emitirRefresh(usuario.id, familia);
  await auditarSesion('LOGIN', usuario.id, { familia });

  return {
    accessToken: await firmarAccessToken(usuario.id),
    refreshToken,
    usuario: await obtenerPerfil(usuario.id),
  };
}

/**
 * Rota el refresh: el presentado queda usado y se emite otro de la misma familia.
 * Presentar uno ya usado significa que alguien mas lo tiene (o lo tuvo): se revoca
 * la familia completa, asi que tanto el atacante como el usuario legitimo deben
 * volver a iniciar sesion.
 */
export async function renovarSesion(refreshToken: string | undefined): Promise<SesionEmitida> {
  if (!refreshToken) throw AppError.noAutenticado('No hay sesion para renovar');

  const registro = await prisma.tokenRefresh.findUnique({
    where: { hash: hashToken(refreshToken) },
    select: {
      id: true,
      usuarioId: true,
      familia: true,
      expiraEn: true,
      usadoEn: true,
      revocadoEn: true,
      usuario: { select: { activo: true } },
    },
  });
  if (!registro || registro.revocadoEn) throw sesionInvalida();

  if (registro.usadoEn) {
    await revocarFamilia(registro.familia);
    await auditarSesion('REFRESH_REUTILIZADO', registro.usuarioId, { familia: registro.familia });
    throw sesionInvalida();
  }
  if (registro.expiraEn <= new Date() || !registro.usuario.activo) {
    await revocarFamilia(registro.familia);
    throw sesionInvalida();
  }

  const nuevo = generarRefreshToken();
  const rotado = await transaccion(async (tx) => {
    // Condicion en el WHERE: si dos peticiones usan el mismo token a la vez, solo
    // una lo consume; la otra cuenta como reuso.
    const { count } = await tx.tokenRefresh.updateMany({
      where: { id: registro.id, usadoEn: null, revocadoEn: null },
      data: { usadoEn: new Date() },
    });
    if (count === 0) return false;
    await tx.tokenRefresh.create({
      data: {
        usuarioId: registro.usuarioId,
        familia: registro.familia,
        hash: hashToken(nuevo),
        expiraEn: new Date(Date.now() + DURACION_REFRESH_MS),
      },
    });
    return true;
  });

  if (!rotado) {
    await revocarFamilia(registro.familia);
    await auditarSesion('REFRESH_REUTILIZADO', registro.usuarioId, { familia: registro.familia });
    throw sesionInvalida();
  }

  return { accessToken: await firmarAccessToken(registro.usuarioId), refreshToken: nuevo };
}

/** Idempotente: sin cookie, o con un token desconocido, no hace nada. */
export async function cerrarSesion(refreshToken: string | undefined): Promise<void> {
  if (!refreshToken) return;
  const registro = await prisma.tokenRefresh.findUnique({
    where: { hash: hashToken(refreshToken) },
    select: { usuarioId: true, familia: true, revocadoEn: true },
  });
  if (!registro || registro.revocadoEn) return;

  await revocarFamilia(registro.familia);
  await auditarSesion('LOGOUT', registro.usuarioId, { familia: registro.familia });
}

// ---------------------------------------------------------------------------
// Reglas de pertenencia (las usa middleware/rbac.ts)
// Un recurso inexistente devuelve false: el cliente recibe 403, no 404, para no
// revelar que ids existen.
// ---------------------------------------------------------------------------

/** El solicitante de la solicitud. */
export async function esDuenoDeSolicitud(usuarioId: number, solicitudId: number): Promise<boolean> {
  const total = await prisma.solicitud.count({
    where: { id: solicitudId, solicitanteId: usuarioId },
  });
  return total > 0;
}

/**
 * Le toca firmar: la solicitud esta en revision (ENVIADA / EN_REVISION), el paso actual
 * de su cadena pide un rol que el usuario tiene vigente y, si ese rol es DOCENTE,
 * al menos un estudiante participante esta matriculado en un curso suyo.
 */
export async function esAprobadorDeSolicitud(
  usuario: UsuarioAutenticado,
  solicitudId: number,
): Promise<boolean> {
  const solicitud = await prisma.solicitud.findUnique({
    where: { id: solicitudId },
    select: { estado: true, pasoActual: true, tipoTramiteId: true },
  });
  if (!solicitud || solicitud.pasoActual === null) return false;
  if (solicitud.estado !== 'ENVIADA' && solicitud.estado !== 'EN_REVISION') return false;

  const paso = await prisma.pasoAprobacion.findUnique({
    where: {
      tipoTramiteId_orden: { tipoTramiteId: solicitud.tipoTramiteId, orden: solicitud.pasoActual },
    },
    select: { rolAprobador: true },
  });
  if (!paso || !usuario.roles.includes(paso.rolAprobador)) return false;

  if (paso.rolAprobador === 'DOCENTE') {
    return esDocenteDeAlgunParticipante(usuario.id, solicitudId);
  }
  return true;
}

async function esDocenteDeAlgunParticipante(
  docenteId: number,
  solicitudId: number,
): Promise<boolean> {
  const total = await prisma.matricula.count({
    where: {
      estado: 'ACTIVA',
      curso: { docenteId },
      usuario: {
        participaciones: {
          some: { solicitudId, rol: { in: ['RESPONSABLE', 'INTEGRANTE'] } },
        },
      },
    },
  });
  return total > 0;
}

export async function esDocenteDeCurso(usuarioId: number, cursoId: number): Promise<boolean> {
  const total = await prisma.curso.count({ where: { id: cursoId, docenteId: usuarioId } });
  return total > 0;
}

/** Miembro activo o lider del equipo. */
export async function esMiembroDeEquipo(usuarioId: number, equipoId: number): Promise<boolean> {
  const total = await prisma.equipo.count({
    where: {
      id: equipoId,
      OR: [{ liderId: usuarioId }, { miembros: { some: { usuarioId, estado: 'ACTIVO' } } }],
    },
  });
  return total > 0;
}
