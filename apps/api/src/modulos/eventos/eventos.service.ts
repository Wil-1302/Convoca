import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import {
  ACCION_CAMBIO_LOGISTICA,
  ESCUELA,
  PORTADA,
  avisoCambioLogistica,
  camposLogisticaCambiados,
  imagenExternaAdmitida,
  type PortadaEvento,
  type PortadaSubida,
} from '@convoca/compartido';
import { env } from '../../config/env.js';
import { icsDeEvento } from '../../dominio/calendario.js';
import { tipoDeImagen } from '../../dominio/archivos.js';
import { fechaLima } from '../../dominio/tiempo-lima.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { enlaceWeb, enviarCorreo } from '../../lib/correo.js';
import { obtenerMinio } from '../../lib/clientes.js';
import { obtenerContexto } from '../../lib/contexto.js';
import { prisma, transaccion, type ClienteTransaccion } from '../../lib/prisma.js';
import type { UsuarioAutenticado } from '../auth/auth.schema.js';
import { crearAvisos } from '../avisos/avisos.service.js';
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
  portadaClave: true,
  estado: true,
  fuente: { select: { nombre: true } },
  etiquetas: { select: { etiqueta: { select: { nombre: true } } } },
} satisfies Prisma.EventoSelect;

type FilaResumen = Prisma.EventoGetPayload<{ select: typeof selectResumen }>;

/** Ultimo tramo de la clave: "<uuid>.<ext>". */
const archivoDe = (clave: string): string => clave.slice(clave.lastIndexOf('/') + 1);

/**
 * La imagen que muestra la web: la portada subida (su URL lleva el uuid, asi que no se adivina
 * por el id del evento y se puede guardar en cache para siempre); si no, la imagen de la
 * fuente, solo de un dominio admitido; si no, null y la web dibuja la portada generada.
 */
export function portadaDe(evento: {
  id: number;
  portadaClave: string | null;
  aficheUrl: string | null;
}): PortadaEvento | null {
  if (evento.portadaClave) {
    return {
      url: `/api/eventos/${evento.id}/portada/${archivoDe(evento.portadaClave)}`,
      forma: 'ancha',
    };
  }
  const externa = imagenExternaAdmitida(evento.aficheUrl);
  return externa ? { url: externa, forma: 'logo' } : null;
}

function aResumen({
  costo,
  etiquetas,
  fuente,
  aficheUrl,
  portadaClave,
  ...fila
}: FilaResumen): EventoResumen {
  return {
    ...fila,
    portada: portadaDe({ id: fila.id, portadaClave, aficheUrl }),
    fuente: fuente?.nombre ?? null,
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
  if (q.tipos) condiciones.push({ tipo: { in: q.tipos } });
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
  if (q.abiertas) {
    const ahora = new Date();
    condiciones.push({
      OR: [
        { inscripcionCierra: { gt: ahora } },
        { inscripcionCierra: null, fechaInicio: { gt: ahora } },
      ],
    });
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

/** Eventos PENDIENTES de verificar, los mas proximos primero (bandeja de DIRECTOR). */
export async function listarPorVerificar(): Promise<EventoResumen[]> {
  const filas = await prisma.evento.findMany({
    where: { estado: 'PENDIENTE' },
    orderBy: [{ fechaInicio: 'asc' }, { id: 'asc' }],
    select: selectResumen,
  });
  return filas.map(aResumen);
}

/** Cuantos eventos esperan verificacion (contador de la bandeja). */
export function contarPorVerificar(): Promise<number> {
  return prisma.evento.count({ where: { estado: 'PENDIENTE' } });
}

/** Roles vigentes hoy (dia de Lima). */
function vigenteHoy(): Prisma.RolAsignadoWhereInput {
  const hoy = new Date(`${fechaLima(new Date())}T00:00:00Z`);
  return {
    vigenteDesde: { lte: hoy },
    OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: hoy } }],
  };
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
      requisitos: true,
      creadoPorId: true,
      verificadoPorId: true,
      verificadoPor: { select: { id: true, nombres: true, apellidos: true } },
      motivoRechazo: true,
      creadoEn: true,
      actualizadoEn: true,
      // Sin sesion, un id que no existe: la lista sale vacia.
      inscripciones: {
        where: { usuarioId: usuario?.id ?? -1, estado: { not: 'CANCELADA' } },
        select: { id: true },
      },
      _count: {
        select: {
          // Solo estudiantes de la escuela: el personal tambien puede inscribirse.
          inscripciones: {
            where: {
              estado: { not: 'CANCELADA' },
              usuario: { roles: { some: { rol: 'ESTUDIANTE', ...vigenteHoy() } } },
            },
          },
          equipos: true,
        },
      },
    },
  });
  if (!evento || !puedeVer(evento, usuario)) throw AppError.noEncontrado('Evento no encontrado');
  // Los tramites que se piden desde un evento de este tipo: son datos de tipos_tramite.
  // Primero los mas propios de este tipo de evento (aplican a menos tipos), luego por nombre.
  const tramites = (
    await prisma.tipoTramite.findMany({
      where: { activo: true, tiposEvento: { has: evento.tipo } },
      orderBy: { nombre: 'asc' },
      select: { codigo: true, nombre: true, descripcion: true, tiposEvento: true },
    })
  )
    .sort((a, b) => a.tiposEvento.length - b.tiposEvento.length)
    .map(({ tiposEvento: _tipos, ...tramite }) => tramite);

  const {
    _count,
    descripcion,
    pais,
    urlOficial,
    premio,
    requisitos,
    creadoPorId,
    verificadoPorId,
    verificadoPor,
    motivoRechazo,
    creadoEn,
    actualizadoEn,
    inscripciones,
    ...resumen
  } = evento;
  return {
    ...aResumen(resumen),
    descripcion,
    pais,
    urlOficial,
    premio,
    requisitos,
    creadoPorId,
    verificadoPorId,
    verificadoPor: resumen.estado === 'VERIFICADO' ? verificadoPor : null,
    motivoRechazo,
    creadoEn,
    actualizadoEn,
    estudiantesInscritos: _count.inscripciones,
    equipos: _count.equipos,
    inscrito: inscripciones.length > 0,
    tramites,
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
// Portadas y calendario
// ---------------------------------------------------------------------------

const EXTENSION_PORTADA = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
} as const;

/**
 * Guarda una portada (ya recortada y reducida por el navegador) y devuelve su clave, que se
 * manda al crear o editar el evento. El tipo se decide por los bytes, no por la cabecera.
 * Una portada que nunca se usa queda en MinIO: la limpiara el barrido de huerfanos.
 */
export async function subirPortada(
  contenido: unknown,
  usuario: UsuarioAutenticado,
): Promise<PortadaSubida> {
  if (!Buffer.isBuffer(contenido) || contenido.length === 0) {
    throw new AppError(400, 'ARCHIVO_VACIO', 'La imagen esta vacia');
  }
  if (contenido.length > PORTADA.maximoBytes) {
    throw new AppError(413, 'ARCHIVO_DEMASIADO_GRANDE', 'La portada pasa de 2 MB');
  }
  const tipo = tipoDeImagen(contenido);
  if (!tipo) {
    throw new AppError(
      415,
      'TIPO_NO_ADMITIDO',
      'La portada tiene que ser una imagen JPG, PNG o WebP',
    );
  }
  const clave = `portadas/${usuario.id}/${randomUUID()}.${EXTENSION_PORTADA[tipo]}`;
  await obtenerMinio().putObject(env.MINIO_BUCKET, clave, contenido, contenido.length, {
    'Content-Type': tipo,
  });
  return { clave };
}

/**
 * Una portada nueva solo puede ser una que subio quien crea o edita (su id va en la clave) y
 * tiene que existir. Mantener la que el evento ya tiene siempre vale.
 */
async function exigirPortadaPropia(
  clave: string,
  usuario: UsuarioAutenticado,
  actual: string | null,
): Promise<void> {
  if (clave === actual) return;
  if (!clave.startsWith(`portadas/${usuario.id}/`)) {
    throw new AppError(400, 'PORTADA_INVALIDA', 'Esa portada no es tuya: vuelve a subirla');
  }
  try {
    await obtenerMinio().statObject(env.MINIO_BUCKET, clave);
  } catch {
    throw new AppError(400, 'PORTADA_INVALIDA', 'No encontramos esa portada: vuelve a subirla');
  }
}

/**
 * La portada subida de un evento. Publica: la URL lleva el uuid de la portada vigente (no se
 * adivina por el id) y por eso tambien la ven los bots de vista previa. 404 si no coincide.
 */
export async function leerPortada(
  id: number,
  archivo: string,
): Promise<{ contenido: Readable; tipo: string }> {
  const evento = await prisma.evento.findUnique({ where: { id }, select: { portadaClave: true } });
  if (!evento?.portadaClave || archivoDe(evento.portadaClave) !== archivo) {
    throw AppError.noEncontrado('Portada no encontrada');
  }
  const extension = archivo.slice(archivo.lastIndexOf('.') + 1);
  const tipo =
    Object.entries(EXTENSION_PORTADA).find(([, ext]) => ext === extension)?.[0] ?? 'image/webp';
  return { contenido: await obtenerMinio().getObject(env.MINIO_BUCKET, evento.portadaClave), tipo };
}

/** El lugar en una linea: "En linea", o sede, ciudad y pais. */
export function lugarDe(evento: {
  modalidad: string;
  sede: string | null;
  ciudad: string | null;
  pais: string;
}): string | null {
  if (evento.modalidad === 'VIRTUAL') return 'En línea';
  return [evento.sede, evento.ciudad, evento.pais].filter(Boolean).join(', ') || null;
}

/** El evento como .ics. `origen` es "https://servidor" (para el enlace a la ficha). */
export async function calendarioDe(
  id: number,
  usuario: Usuario,
  origen: string,
): Promise<{ ics: string; titulo: string }> {
  const evento = await prisma.evento.findUnique({
    where: { id },
    select: {
      id: true,
      titulo: true,
      descripcion: true,
      fechaInicio: true,
      fechaFin: true,
      inscripcionCierra: true,
      modalidad: true,
      sede: true,
      ciudad: true,
      pais: true,
      estado: true,
      creadoPorId: true,
    },
  });
  if (!evento || !puedeVer(evento, usuario)) throw AppError.noEncontrado('Evento no encontrado');
  const ics = icsDeEvento(
    {
      ...evento,
      lugar: lugarDe(evento),
      url: `${origen}/eventos/${evento.id}`,
    },
    new Date(),
  );
  return { ics, titulo: evento.titulo };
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
  if (campos.portadaClave) await exigirPortadaPropia(campos.portadaClave, usuario, null);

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

/**
 * El creador edita solo mientras el evento esta PENDIENTE, y quien verifica tambien (para
 * corregirlo antes de verificarlo); DIRECTOR edita siempre y el evento conserva su estado. Si en un evento VERIFICADO cambia la fecha o el lugar,
 * queda una fila EVENTO_CAMBIO_LOGISTICA en auditoria y se encola un aviso para cada
 * inscrito (fila en notificaciones con enviadaEn nulo; el envio lo hara el modulo de
 * notificaciones). El agregador hace lo mismo con avisoCambioLogistica (compartido).
 */
export async function editarEvento(
  id: number,
  cambios: EditarEvento,
  usuario: UsuarioAutenticado,
): Promise<FichaEvento> {
  await transaccion(async (tx) => {
    const actual = await tx.evento.findUnique({ where: { id } });
    if (!actual) throw AppError.noEncontrado('Evento no encontrado');

    // Quien verifica puede corregir un evento PENDIENTE antes de verificarlo.
    const verificaPendiente =
      actual.estado === 'PENDIENTE' &&
      usuario.roles.some((r) => (ROLES_VERIFICADORES as readonly string[]).includes(r));
    if (!usuario.roles.includes('DIRECTOR') && !verificaPendiente) {
      if (actual.creadoPorId !== usuario.id) throw AppError.prohibido();
      if (actual.estado !== 'PENDIENTE') {
        throw AppError.prohibido('Solo puedes editar tu evento mientras esta pendiente');
      }
    }

    const { etiquetas, ...campos } = cambios;
    if (campos.portadaClave) {
      await exigirPortadaPropia(campos.portadaClave, usuario, actual.portadaClave);
    }

    // El PATCH es parcial: las reglas de fechas se revisan sobre el resultado final.
    fechasEventoSchema.parse({
      fechaInicio: campos.fechaInicio ?? actual.fechaInicio,
      fechaFin: campos.fechaFin ?? actual.fechaFin,
      inscripcionCierra:
        campos.inscripcionCierra === undefined
          ? actual.inscripcionCierra
          : campos.inscripcionCierra,
    });

    await tx.evento.update({
      where: { id },
      data: {
        ...campos,
        // Lo edito una persona: si vino del agregador, este ya no lo sobrescribe.
        editadoAManoEn: new Date(),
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

    const cambiados = camposLogisticaCambiados(actual, campos);
    if (actual.estado !== 'VERIFICADO' || cambiados.length === 0) return;

    const inscritos = await tx.inscripcion.findMany({
      where: { eventoId: id, estado: { not: 'CANCELADA' } },
      select: { usuarioId: true },
    });
    const aviso = avisoCambioLogistica(actual, actual, campos, cambiados, inscritos.length);
    await tx.notificacion.createMany({
      // canal APP por defecto: el aviso en la app; push, correo o Telegram van aparte.
      data: inscritos.map(({ usuarioId }) => ({ usuarioId, ...aviso.notificacion })),
    });
    await tx.auditoria.create({
      data: {
        usuarioId: usuario.id,
        accion: ACCION_CAMBIO_LOGISTICA,
        entidad: 'eventos',
        entidadId: String(id),
        ...aviso.auditoria,
        ip: obtenerContexto()?.ip ?? null,
      },
    });
  });
  return obtenerFicha(id, usuario);
}

/**
 * Solo un evento PENDIENTE se verifica o se rechaza. A quien lo publico le llega el aviso en
 * la app y, si lo rechazaron, un correo con el motivo (si el correo falla, el rechazo queda
 * igual: el aviso en la app basta).
 */
async function decidir(
  id: number,
  usuario: UsuarioAutenticado,
  data: Prisma.EventoUpdateManyMutationInput & { verificadoPorId?: number | null },
  aviso: (evento: { titulo: string }) => { titulo: string; cuerpo: string },
): Promise<FichaEvento> {
  const evento = await transaccion(async (tx) => {
    const { count } = await tx.evento.updateMany({ where: { id, estado: 'PENDIENTE' }, data });
    if (count === 0) {
      const existe = await tx.evento.count({ where: { id } });
      if (!existe) throw AppError.noEncontrado('Evento no encontrado');
      throw new AppError(409, 'ESTADO_INVALIDO', 'Solo se puede decidir sobre un evento pendiente');
    }
    const fila = await tx.evento.findUniqueOrThrow({
      where: { id },
      select: { titulo: true, creadoPor: { select: { id: true, email: true, nombres: true } } },
    });
    if (fila.creadoPor && fila.creadoPor.id !== usuario.id) {
      await crearAvisos(tx, {
        usuarioIds: [fila.creadoPor.id],
        ...aviso(fila),
        enlace: `/eventos/${id}`,
      });
    }
    return fila;
  });

  if (data.estado === 'RECHAZADO' && evento.creadoPor && evento.creadoPor.id !== usuario.id) {
    try {
      await enviarCorreo({
        para: evento.creadoPor.email,
        asunto: 'Tu evento no se publicó en Convoca',
        texto: [
          `Hola, ${evento.creadoPor.nombres}:`,
          '',
          `Revisamos «${evento.titulo}» y no se publicó en la cartelera. El motivo:`,
          '',
          `«${typeof data.motivoRechazo === 'string' ? data.motivoRechazo : ''}»`,
          '',
          'Si lo puedes corregir, publícalo de nuevo con los datos completos.',
          '',
          `Convoca · ${ESCUELA.corto}`,
        ].join('\n'),
        boton: { texto: 'Ver mi evento', url: enlaceWeb(`/eventos/${id}`) },
      });
    } catch (error) {
      if (!(error instanceof AppError && error.codigo === 'CORREO_NO_ENVIADO')) throw error;
    }
  }
  return obtenerFicha(id, usuario);
}

export function verificarEvento(id: number, usuario: UsuarioAutenticado): Promise<FichaEvento> {
  return decidir(
    id,
    usuario,
    { estado: 'VERIFICADO', verificadoPorId: usuario.id, motivoRechazo: null },
    (e) => ({
      titulo: 'Tu evento ya está en la cartelera',
      cuerpo: `«${e.titulo}» se verificó y ya lo ve toda la escuela.`,
    }),
  );
}

/** Quien rechazo queda en auditoria (el trigger registra el UPDATE con su usuario). */
export function rechazarEvento(
  id: number,
  motivo: string,
  usuario: UsuarioAutenticado,
): Promise<FichaEvento> {
  return decidir(
    id,
    usuario,
    { estado: 'RECHAZADO', verificadoPorId: null, motivoRechazo: motivo },
    (e) => ({ titulo: 'Tu evento no se publicó', cuerpo: `«${e.titulo}»: ${motivo}` }),
  );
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
