import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { obtenerContexto } from '../../lib/contexto.js';
import { prisma, transaccion, type ClienteTransaccion } from '../../lib/prisma.js';
import type { UsuarioAutenticado } from '../auth/auth.schema.js';
import {
  ROLES_CREAN_VERIFICADO,
  ROLES_VERIFICADORES,
  cursorEventosSchema,
  fechasEventoSchema,
  type CrearEvento,
  type CursorEventos,
  type EditarEvento,
  type EquipoDeEvento,
  type EventoResumen,
  type FichaEvento,
  type InscripcionEvento,
  type ListarEventosQuery,
  type OrdenEventos,
  type PaginaEventos,
} from './eventos.schema.js';

type Usuario = UsuarioAutenticado | undefined;

const tieneAlguno = (usuario: Usuario, roles: readonly string[]): boolean =>
  usuario?.roles.some((rol) => roles.includes(rol)) ?? false;

const esVerificador = (usuario: Usuario): boolean => tieneAlguno(usuario, ROLES_VERIFICADORES);

/**
 * Quien ve que: todos ven los VERIFICADOS; el creador ve los suyos en cualquier estado;
 * DOCENTE y DIRECTOR (verificadores) ven todos.
 */
function puedeVer(evento: { estado: string; creadoPorId: number | null }, usuario: Usuario) {
  return (
    evento.estado === 'VERIFICADO' ||
    esVerificador(usuario) ||
    (usuario !== undefined && evento.creadoPorId === usuario.id)
  );
}

/** Un evento que el usuario no puede ver responde 404, igual que uno inexistente. */
async function exigirVisible(id: number, usuario: Usuario) {
  const evento = await prisma.evento.findUnique({
    where: { id },
    select: { estado: true, creadoPorId: true, inscripcionCierra: true, fechaInicio: true },
  });
  if (!evento || !puedeVer(evento, usuario)) throw AppError.noEncontrado('Evento no encontrado');
  return evento;
}

// ---------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------

const selectResumen = {
  id: true,
  titulo: true,
  tipo: true,
  modalidad: true,
  organizador: true,
  sede: true,
  ciudad: true,
  fechaInicio: true,
  fechaFin: true,
  inscripcionCierra: true,
  costo: true,
  moneda: true,
  otorgaCertificado: true,
  requiereViaje: true,
  aficheUrl: true,
  estado: true,
  etiquetas: { select: { etiqueta: { select: { nombre: true } } } },
} satisfies Prisma.EventoSelect;

type FilaResumen = Prisma.EventoGetPayload<{ select: typeof selectResumen }>;

function aResumen({ costo, etiquetas, ...fila }: FilaResumen): EventoResumen {
  return {
    ...fila,
    costo: costo?.toFixed(2) ?? null,
    etiquetas: etiquetas.map((e) => e.etiqueta.nombre).sort(),
  };
}

function codificarCursor(cursor: CursorEventos): string {
  return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

function decodificarCursor(texto: string, orden: OrdenEventos): CursorEventos {
  let contenido: unknown;
  try {
    contenido = JSON.parse(Buffer.from(texto, 'base64url').toString('utf8'));
  } catch {
    contenido = undefined;
  }
  const resultado = cursorEventosSchema.safeParse(contenido);
  if (!resultado.success || resultado.data.o !== orden) {
    throw new AppError(400, 'CURSOR_INVALIDO', 'El cursor no es valido para este orden');
  }
  return resultado.data;
}

/**
 * Paginado por clave (keyset): la pagina siguiente empieza estrictamente despues de
 * (valor de orden, id) del ultimo elemento. El id desempata fechas iguales, asi que
 * no se repiten ni se saltan elementos aunque se inserten eventos entre paginas.
 * En el orden por inscripcionCierra los eventos sin cierre van al final.
 */
function despuesDelCursor({ o, v, id }: CursorEventos): Prisma.EventoWhereInput {
  const valor = v === null ? null : new Date(v);
  if (o === 'fechaInicio') {
    return valor === null
      ? {}
      : { OR: [{ fechaInicio: { gt: valor } }, { fechaInicio: valor, id: { gt: id } }] };
  }
  if (valor === null) return { inscripcionCierra: null, id: { gt: id } };
  return {
    OR: [
      { inscripcionCierra: { gt: valor } },
      { inscripcionCierra: valor, id: { gt: id } },
      { inscripcionCierra: null },
    ],
  };
}

function ordenPrisma(orden: OrdenEventos): Prisma.EventoOrderByWithRelationInput[] {
  return orden === 'fechaInicio'
    ? [{ fechaInicio: 'asc' }, { id: 'asc' }]
    : [{ inscripcionCierra: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }];
}

function filtros(q: ListarEventosQuery, usuario: Usuario): Prisma.EventoWhereInput[] {
  const condiciones: Prisma.EventoWhereInput[] = [];

  if (q.soloVerificados) condiciones.push({ estado: 'VERIFICADO' });
  else if (!esVerificador(usuario)) {
    condiciones.push(
      usuario
        ? { OR: [{ estado: 'VERIFICADO' }, { creadoPorId: usuario.id }] }
        : { estado: 'VERIFICADO' },
    );
  }

  if (q.tipo) condiciones.push({ tipo: q.tipo });
  if (q.modalidad) condiciones.push({ modalidad: q.modalidad });
  if (q.gratuito !== undefined) {
    condiciones.push(
      q.gratuito ? { OR: [{ costo: null }, { costo: { lte: 0 } }] } : { costo: { gt: 0 } },
    );
  }
  if (q.etiqueta) condiciones.push({ etiquetas: { some: { etiqueta: { nombre: q.etiqueta } } } });
  if (q.requiereViaje !== undefined) condiciones.push({ requiereViaje: q.requiereViaje });
  if (q.otorgaCertificado !== undefined) {
    condiciones.push({ otorgaCertificado: q.otorgaCertificado });
  }
  if (q.desde) condiciones.push({ fechaFin: { gte: q.desde } });
  if (q.hasta) condiciones.push({ fechaInicio: { lte: q.hasta } });
  if (q.q) {
    condiciones.push({
      OR: [
        { titulo: { contains: q.q, mode: 'insensitive' } },
        { organizador: { contains: q.q, mode: 'insensitive' } },
      ],
    });
  }
  if (q.cursor) condiciones.push(despuesDelCursor(decodificarCursor(q.cursor, q.orden)));

  return condiciones;
}

export async function listarEventos(
  consulta: ListarEventosQuery,
  usuario: Usuario,
): Promise<PaginaEventos> {
  const filas = await prisma.evento.findMany({
    where: { AND: filtros(consulta, usuario) },
    orderBy: ordenPrisma(consulta.orden),
    take: consulta.limite + 1, // uno de mas para saber si hay otra pagina
    select: selectResumen,
  });

  const pagina = filas.slice(0, consulta.limite);
  const ultimo = pagina.at(-1);
  const siguienteCursor =
    filas.length > consulta.limite && ultimo
      ? codificarCursor({
          o: consulta.orden,
          v:
            (consulta.orden === 'fechaInicio'
              ? ultimo.fechaInicio
              : ultimo.inscripcionCierra
            )?.toISOString() ?? null,
          id: ultimo.id,
        })
      : null;

  return { eventos: pagina.map(aResumen), siguienteCursor };
}

export async function obtenerFicha(id: number, usuario: Usuario): Promise<FichaEvento> {
  const evento = await prisma.evento.findUnique({
    where: { id },
    select: {
      ...selectResumen,
      descripcion: true,
      pais: true,
      urlOficial: true,
      premio: true,
      creadoPorId: true,
      verificadoPorId: true,
      motivoRechazo: true,
      creadoEn: true,
      actualizadoEn: true,
      _count: {
        select: {
          inscripciones: { where: { estado: { not: 'CANCELADA' } } },
          equipos: true,
        },
      },
    },
  });
  if (!evento || !puedeVer(evento, usuario)) throw AppError.noEncontrado('Evento no encontrado');

  const {
    _count,
    descripcion,
    pais,
    urlOficial,
    premio,
    creadoPorId,
    verificadoPorId,
    motivoRechazo,
    creadoEn,
    actualizadoEn,
    ...resumen
  } = evento;
  return {
    ...aResumen(resumen),
    descripcion,
    pais,
    urlOficial,
    premio,
    creadoPorId,
    verificadoPorId,
    motivoRechazo,
    creadoEn,
    actualizadoEn,
    inscritos: _count.inscripciones,
    equipos: _count.equipos,
  };
}

export async function listarEquipos(id: number, usuario: Usuario): Promise<EquipoDeEvento[]> {
  await exigirVisible(id, usuario);
  const persona = { select: { id: true, nombres: true, apellidos: true } } as const;
  const equipos = await prisma.equipo.findMany({
    where: { eventoId: id },
    orderBy: { nombre: 'asc' },
    select: {
      id: true,
      nombre: true,
      cupo: true,
      abierto: true,
      estado: true,
      lider: persona,
      miembros: {
        where: { estado: 'ACTIVO' },
        orderBy: { unidoEn: 'asc' },
        select: { rolTecnico: true, usuario: persona },
      },
    },
  });
  return equipos.map(({ miembros, ...equipo }) => ({
    ...equipo,
    miembros: miembros.map((m) => ({ ...m.usuario, rolTecnico: m.rolTecnico })),
  }));
}

// ---------------------------------------------------------------------------
// Escritura
// ---------------------------------------------------------------------------

/** Ids de las etiquetas (ya normalizadas por el schema), creando las que falten. */
async function asegurarEtiquetas(tx: ClienteTransaccion, nombres: string[]): Promise<number[]> {
  const ids: number[] = [];
  for (const nombre of nombres) {
    const { id } = await tx.etiqueta.upsert({
      where: { nombre },
      create: { nombre },
      update: {},
      select: { id: true },
    });
    ids.push(id);
  }
  return ids;
}

export async function crearEvento(
  datos: CrearEvento,
  usuario: UsuarioAutenticado,
): Promise<FichaEvento> {
  const nace = tieneAlguno(usuario, ROLES_CREAN_VERIFICADO)
    ? { estado: 'VERIFICADO' as const, verificadoPorId: usuario.id }
    : { estado: 'PENDIENTE' as const, verificadoPorId: null };
  const { etiquetas = [], ...campos } = datos;

  const { id } = await transaccion(async (tx) => {
    const etiquetaIds = await asegurarEtiquetas(tx, etiquetas);
    return tx.evento.create({
      data: {
        ...campos,
        ...nace,
        creadoPorId: usuario.id,
        etiquetas: { create: etiquetaIds.map((etiquetaId) => ({ etiquetaId })) },
      },
      select: { id: true },
    });
  });
  return obtenerFicha(id, usuario);
}

/** Lo que un inscrito necesita saber si cambia: cuando y donde. */
const CAMPOS_LOGISTICA = {
  fechaInicio: 'Inicio',
  fechaFin: 'Fin',
  inscripcionCierra: 'Cierre de inscripciones',
  sede: 'Sede',
  ciudad: 'Ciudad',
} as const;
type CampoLogistica = keyof typeof CAMPOS_LOGISTICA;
const NOMBRES_LOGISTICA = Object.keys(CAMPOS_LOGISTICA) as CampoLogistica[];

type ValorCampo = Date | string | null | undefined;

function mismoValor(a: ValorCampo, b: ValorCampo): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
}

const aJson = (valor: ValorCampo): string | null =>
  valor instanceof Date ? valor.toISOString() : (valor ?? null);

const formatoFecha = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  dateStyle: 'long',
  timeStyle: 'short',
});

const legible = (valor: ValorCampo): string =>
  valor instanceof Date ? formatoFecha.format(valor) : (valor ?? 'sin definir');

/**
 * El creador edita solo mientras el evento esta PENDIENTE; DIRECTOR edita siempre y el
 * evento conserva su estado. Si en un evento VERIFICADO cambia la fecha o el lugar,
 * queda una fila EVENTO_CAMBIO_LOGISTICA en auditoria y se encola un aviso para cada
 * inscrito (fila en notificaciones con enviadaEn nulo; el envio lo hara el modulo de
 * notificaciones).
 */
export async function editarEvento(
  id: number,
  cambios: EditarEvento,
  usuario: UsuarioAutenticado,
): Promise<FichaEvento> {
  await transaccion(async (tx) => {
    const actual = await tx.evento.findUnique({ where: { id } });
    if (!actual) throw AppError.noEncontrado('Evento no encontrado');

    if (!usuario.roles.includes('DIRECTOR')) {
      if (actual.creadoPorId !== usuario.id) throw AppError.prohibido();
      if (actual.estado !== 'PENDIENTE') {
        throw AppError.prohibido('Solo puedes editar tu evento mientras esta pendiente');
      }
    }

    const { etiquetas, ...campos } = cambios;

    // El PATCH es parcial: las reglas de fechas se revisan sobre el resultado final.
    fechasEventoSchema.parse({
      fechaInicio: campos.fechaInicio ?? actual.fechaInicio,
      fechaFin: campos.fechaFin ?? actual.fechaFin,
      inscripcionCierra:
        campos.inscripcionCierra === undefined
          ? actual.inscripcionCierra
          : campos.inscripcionCierra,
    });

    const sensibles = CAMPOS_REVERIFICACION.filter(
      (campo) => campos[campo] !== undefined && !mismoValor(campos[campo], actual[campo]),
    );
    const vuelveAPendiente = actual.estado === 'VERIFICADO' && sensibles.length > 0;

    await tx.evento.update({
      where: { id },
      data: {
        ...campos,
        ...(vuelveAPendiente ? { estado: 'PENDIENTE', verificadoPorId: null } : {}),
        ...(etiquetas
          ? {
              etiquetas: {
                deleteMany: {},
                create: (await asegurarEtiquetas(tx, etiquetas)).map((etiquetaId) => ({
                  etiquetaId,
                })),
              },
            }
          : {}),
      },
    });

    const cambiados = NOMBRES_LOGISTICA.filter(
      (campo) => campos[campo] !== undefined && !mismoValor(campos[campo], actual[campo]),
    );
    if (actual.estado !== 'VERIFICADO' || cambiados.length === 0) return;

    const inscritos = await tx.inscripcion.findMany({
      where: { eventoId: id, estado: { not: 'CANCELADA' } },
      select: { usuarioId: true },
    });
    const detalle = cambiados
      .map((c) => `${CAMPOS_LOGISTICA[c]}: ${legible(actual[c])} -> ${legible(campos[c])}`)
      .join('\n');
    await tx.notificacion.createMany({
      data: inscritos.map(({ usuarioId }) => ({
        usuarioId,
        canal: 'PUSH' as const,
        titulo: `Cambio en "${actual.titulo}"`.slice(0, 200),
        cuerpo: `El evento en el que estas inscrito cambio:\n${detalle}`,
        enlace: `/eventos/${id}`,
      })),
    });

    await tx.auditoria.create({
      data: {
        usuarioId: usuario.id,
        accion: 'EVENTO_CAMBIO_LOGISTICA',
        entidad: 'eventos',
        entidadId: String(id),
        antes: Object.fromEntries(cambiados.map((c) => [c, aJson(actual[c])])),
        despues: {
          ...Object.fromEntries(cambiados.map((c) => [c, aJson(campos[c])])),
          camposModificados: cambiados,
          inscritosAvisados: inscritos.length,
        },
        ip: obtenerContexto()?.ip ?? null,
      },
    });
  });
  return obtenerFicha(id, usuario);
}

/** Solo un evento PENDIENTE se verifica o se rechaza. */
async function decidir(
  id: number,
  usuario: UsuarioAutenticado,
  data: Prisma.EventoUpdateManyMutationInput & { verificadoPorId?: number | null },
): Promise<FichaEvento> {
  const { count } = await prisma.evento.updateMany({ where: { id, estado: 'PENDIENTE' }, data });
  if (count === 0) {
    const existe = await prisma.evento.count({ where: { id } });
    if (!existe) throw AppError.noEncontrado('Evento no encontrado');
    throw new AppError(409, 'ESTADO_INVALIDO', 'Solo se puede decidir sobre un evento pendiente');
  }
  return obtenerFicha(id, usuario);
}

export function verificarEvento(id: number, usuario: UsuarioAutenticado): Promise<FichaEvento> {
  return decidir(id, usuario, {
    estado: 'VERIFICADO',
    verificadoPorId: usuario.id,
    motivoRechazo: null,
  });
}

/** Quien rechazo queda en auditoria (el trigger registra el UPDATE con su usuario). */
export function rechazarEvento(
  id: number,
  motivo: string,
  usuario: UsuarioAutenticado,
): Promise<FichaEvento> {
  return decidir(id, usuario, {
    estado: 'RECHAZADO',
    verificadoPorId: null,
    motivoRechazo: motivo,
  });
}

// ---------------------------------------------------------------------------
// Inscripciones
// ---------------------------------------------------------------------------

const yaInscrito = (): AppError =>
  new AppError(409, 'YA_INSCRITO', 'Ya estas inscrito en este evento');

const esUnicoDuplicado = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

export async function inscribirse(
  eventoId: number,
  usuario: UsuarioAutenticado,
): Promise<InscripcionEvento> {
  const evento = await exigirVisible(eventoId, usuario);
  if (evento.estado !== 'VERIFICADO') {
    throw new AppError(
      409,
      'EVENTO_NO_VERIFICADO',
      'Solo puedes inscribirte en eventos verificados',
    );
  }
  // Sin fecha de cierre, se puede hasta que el evento empieza.
  const cierre = evento.inscripcionCierra ?? evento.fechaInicio;
  if (cierre <= new Date()) {
    throw new AppError(409, 'INSCRIPCION_CERRADA', 'Las inscripciones de este evento ya cerraron');
  }

  const clave = { eventoId_usuarioId: { eventoId, usuarioId: usuario.id } };
  const existente = await prisma.inscripcion.findUnique({ where: clave, select: { estado: true } });
  if (existente && existente.estado !== 'CANCELADA') throw yaInscrito();

  const select = { eventoId: true, estado: true, creadaEn: true } as const;
  try {
    if (existente) {
      // Una inscripcion cancelada se reactiva: la fila es unica por evento y usuario.
      return await prisma.inscripcion.update({
        where: clave,
        data: { estado: 'PENDIENTE', equipoId: null },
        select,
      });
    }
    return await prisma.inscripcion.create({
      data: { eventoId, usuarioId: usuario.id },
      select,
    });
  } catch (error) {
    if (esUnicoDuplicado(error)) throw yaInscrito(); // dos peticiones a la vez
    throw error;
  }
}

/** La inscripcion no se borra: queda CANCELADA (y la auditoria registra el cambio). */
export async function cancelarInscripcion(
  eventoId: number,
  usuario: UsuarioAutenticado,
): Promise<InscripcionEvento> {
  const { count } = await prisma.inscripcion.updateMany({
    where: { eventoId, usuarioId: usuario.id, estado: { not: 'CANCELADA' } },
    data: { estado: 'CANCELADA' },
  });
  if (count === 0) throw AppError.noEncontrado('No estas inscrito en este evento');
  return prisma.inscripcion.findUniqueOrThrow({
    where: { eventoId_usuarioId: { eventoId, usuarioId: usuario.id } },
    select: { eventoId: true, estado: true, creadaEn: true },
  });
}
