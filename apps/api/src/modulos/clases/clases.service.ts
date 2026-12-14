import {
  cruzarClases,
  rangoDeDias,
  type HorarioClase,
  type Rango,
} from '../../dominio/clases/cruce.js';
import { fechaDeColumna, horaDeColumna } from '../../dominio/tiempo-lima.js';
import { AppError } from '../../lib/app-error.js';
import { prisma } from '../../lib/prisma.js';
import type { UsuarioAutenticado } from '../auth/auth.schema.js';
import { esAprobadorDeSolicitud, firmaLaCadena } from '../auth/auth.service.js';
import { puedeVerSolicitud } from '../solicitudes/solicitudes.service.js';
import type { ClasesAfectadas } from './clases.schema.js';

/**
 * Clases que pierde cada participante de una solicitud. Se calculan al pedirlas (no se
 * guardan todavia en clases_afectadas): el cruce es una funcion pura
 * (dominio/clases/cruce.ts) sobre los horarios de los cursos que cada participante lleva
 * (matricula ACTIVA) o dicta.
 *
 * Rango, en hora de Lima: fechaSalida-fechaRetorno de la solicitud (dias completos) si
 * estan las dos; si no, inicio-fin del evento; si tampoco hay evento, ninguna clase.
 *
 * Permisos: 404 si no ve la solicitud; 403 si la ve pero no es participante ni firma su
 * cadena (p. ej. DIRECTOR en un tramite que no pasa por el).
 */

const persona = { select: { id: true, nombres: true, apellidos: true } } as const;

export async function clasesAfectadas(
  id: number,
  usuario: UsuarioAutenticado,
): Promise<ClasesAfectadas> {
  if (!(await puedeVerSolicitud(id, usuario))) {
    throw AppError.noEncontrado('Solicitud no encontrada');
  }
  const solicitud = await prisma.solicitud.findUniqueOrThrow({
    where: { id },
    select: {
      solicitanteId: true,
      fechaSalida: true,
      fechaRetorno: true,
      evento: { select: { fechaInicio: true, fechaFin: true } },
      participantes: {
        orderBy: [{ rol: 'asc' }, { id: 'asc' }],
        select: { usuario: persona },
      },
    },
  });
  // Quien todavia no tiene cuenta no tiene matriculas: se cuenta aparte.
  const conCuenta = solicitud.participantes.flatMap((p) => (p.usuario ? [p.usuario] : []));
  const sinCuenta = solicitud.participantes.length - conCuenta.length;
  const ids = conCuenta.map((u) => u.id);
  const esParticipante = solicitud.solicitanteId === usuario.id || ids.includes(usuario.id);
  if (
    !esParticipante &&
    !(await firmaLaCadena(usuario, id)) &&
    !(await esAprobadorDeSolicitud(usuario, id))
  ) {
    throw AppError.prohibido('Solo los participantes y quienes firman la solicitud ven sus clases');
  }

  let rango: Rango | null = null;
  let origen: ClasesAfectadas['origen'] = 'SIN_FECHAS';
  if (solicitud.fechaSalida && solicitud.fechaRetorno) {
    rango = rangoDeDias(
      fechaDeColumna(solicitud.fechaSalida),
      fechaDeColumna(solicitud.fechaRetorno),
    );
    origen = 'SOLICITUD';
  } else if (solicitud.evento) {
    rango = { desde: solicitud.evento.fechaInicio, hasta: solicitud.evento.fechaFin };
    origen = 'EVENTO';
  }
  if (!rango) {
    return {
      origen,
      desde: null,
      hasta: null,
      participantes: conCuenta.map((u) => ({ usuario: u, clases: [] })),
      sinCuenta,
      sinHorario: 0,
      total: { clases: 0, cursos: 0 },
    };
  }

  const horarios = await prisma.horario.findMany({
    where: {
      curso: {
        OR: [
          { docenteId: { in: ids } },
          { matriculas: { some: { usuarioId: { in: ids }, estado: 'ACTIVA' } } },
        ],
      },
    },
    select: {
      diaSemana: true,
      horaInicio: true,
      horaFin: true,
      curso: {
        select: {
          id: true,
          codigo: true,
          nombre: true,
          docente: persona,
          matriculas: {
            where: { usuarioId: { in: ids }, estado: 'ACTIVA' },
            select: { usuarioId: true },
          },
        },
      },
    },
  });

  const deParticipante = (usuarioId: number): HorarioClase[] =>
    horarios
      .filter(
        (h) =>
          h.curso.docente.id === usuarioId ||
          h.curso.matriculas.some((m) => m.usuarioId === usuarioId),
      )
      .map((h) => ({
        curso: { id: h.curso.id, codigo: h.curso.codigo, nombre: h.curso.nombre },
        docente: h.curso.docente,
        diaSemana: h.diaSemana,
        horaInicio: horaDeColumna(h.horaInicio),
        horaFin: horaDeColumna(h.horaFin),
      }));

  const cruce = cruzarClases(
    conCuenta.map((u) => ({
      participante: u,
      horarios: deParticipante(u.id),
    })),
    rango,
  );
  const clases = cruce.flatMap((c) => c.clases);
  return {
    origen,
    desde: rango.desde,
    hasta: rango.hasta,
    participantes: cruce.map(({ participante, clases: propias }) => ({
      usuario: participante,
      clases: propias,
    })),
    sinCuenta,
    sinHorario: conCuenta.filter((u) => deParticipante(u.id).length === 0).length,
    total: { clases: clases.length, cursos: new Set(clases.map((c) => c.curso.id)).size },
  };
}
