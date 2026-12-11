/**
 * Tableros del Inicio. Todo sale de consultas a la base; nada se inventa: si hay pocos
 * datos, las listas llegan vacias y la web muestra su estado vacio.
 *
 * Participacion: un estudiante "participa" en un evento cuando figura en participantes de
 * una solicitud APROBADA, EN_CURSO o CERRADA ligada a ese evento. Se cuenta una vez por
 * estudiante y evento (aunque haya pedido dos tramites para el mismo), en el semestre en
 * que empieza el evento.
 */
import {
  calcularInsignias,
  mesesDe,
  promocionDe,
  semaforoDeEspera,
  semestreDe,
  type CierreProximo,
  type EstadoMiniPaso,
  type MiniPaso,
  type Ranking,
  type RolUsuario,
  type Semestre,
  type TableroComunidad,
  type TableroDireccion,
  type TableroEstudiante,
  type TableroFirmante,
  type TipoEvento,
} from '@convoca/compartido';
import { diaSiguiente, fechaLima, instanteLima } from '../../dominio/tiempo-lima.js';
import { prisma } from '../../lib/prisma.js';
import type { UsuarioAutenticado } from '../auth/auth.schema.js';
import { obtenerBandeja } from '../aprobaciones/aprobaciones.service.js';

const DIA_MS = 24 * 60 * 60 * 1000;
const ESTADOS_PARTICIPACION = ['APROBADA', 'EN_CURSO', 'CERRADA'] as const;

interface Rango {
  semestre: Semestre;
  desde: Date;
  /** Exclusivo: medianoche de Lima del dia siguiente al ultimo. */
  hasta: Date;
}

function semestreActual(ahora: Date): Rango {
  const semestre = semestreDe(fechaLima(ahora));
  return {
    semestre,
    desde: instanteLima(semestre.desde),
    hasta: instanteLima(diaSiguiente(semestre.hasta)),
  };
}

// ---------------------------------------------------------------------------
// Piezas compartidas
// ---------------------------------------------------------------------------

async function ranking(
  { semestre, desde, hasta }: Rango,
  usuario: UsuarioAutenticado,
  ahora: Date,
): Promise<Ranking> {
  const hoy = fechaLima(ahora);
  const filas = await prisma.$queryRaw<
    { promocion: string; estudiantes: number; participantes: number; participaciones: number }[]
  >`
    WITH estudiantes AS (
      SELECT DISTINCT u.id, left(u.codigo_alumno, 4) AS promocion
      FROM usuarios u
      JOIN roles_usuario r ON r.usuario_id = u.id AND r.rol = 'ESTUDIANTE'
      WHERE u.activo AND u.codigo_alumno ~ '^(19|20)[0-9]{2}'
        AND (r.vigente_hasta IS NULL OR r.vigente_hasta >= ${hoy}::date)
    ),
    participaciones AS (
      SELECT DISTINCT pa.usuario_id, e.id AS evento_id
      FROM participantes pa
      JOIN solicitudes s ON s.id = pa.solicitud_id
      JOIN eventos e ON e.id = s.evento_id
      WHERE s.estado::text = ANY(${ESTADOS_PARTICIPACION}::text[])
        AND e.fecha_inicio >= ${desde} AND e.fecha_inicio < ${hasta}
    )
    SELECT es.promocion,
           count(DISTINCT es.id)::int AS estudiantes,
           count(DISTINCT pa.usuario_id)::int AS participantes,
           count(pa.evento_id)::int AS participaciones
    FROM estudiantes es
    LEFT JOIN participaciones pa ON pa.usuario_id = es.id
    GROUP BY es.promocion`;

  const tasa = (f: { estudiantes: number; participantes: number }) =>
    f.estudiantes === 0 ? 0 : f.participantes / f.estudiantes;
  filas.sort(
    (a, b) =>
      tasa(b) - tasa(a) ||
      b.participaciones - a.participaciones ||
      a.promocion.localeCompare(b.promocion),
  );

  // Solo un estudiante cuenta en el ranking: solo a el se le resalta su promocion.
  const yo = usuario.roles.includes('ESTUDIANTE')
    ? await prisma.usuario.findUnique({ where: { id: usuario.id }, select: { codigoAlumno: true } })
    : null;
  return { semestre: semestre.codigo, filas, miPromocion: promocionDe(yo?.codigoAlumno ?? null) };
}

async function cierresProximos(ahora: Date): Promise<CierreProximo<Date>[]> {
  const eventos = await prisma.evento.findMany({
    where: { estado: 'VERIFICADO', inscripcionCierra: { gt: ahora } },
    orderBy: [{ inscripcionCierra: 'asc' }, { id: 'asc' }],
    take: 4,
    select: { id: true, titulo: true, tipo: true, modalidad: true, inscripcionCierra: true },
  });
  return eventos.flatMap((e) =>
    e.inscripcionCierra
      ? [
          {
            eventoId: e.id,
            titulo: e.titulo,
            tipo: e.tipo,
            modalidad: e.modalidad,
            cierra: e.inscripcionCierra,
          },
        ]
      : [],
  );
}

async function eventosPorMes({ semestre, desde, hasta }: Rango) {
  const filas = await prisma.$queryRaw<{ mes: string; eventos: number }[]>`
    SELECT to_char(e.fecha_inicio - interval '5 hours', 'YYYY-MM') AS mes,
           count(*)::int AS eventos
    FROM eventos e
    WHERE e.estado = 'VERIFICADO' AND e.fecha_inicio >= ${desde} AND e.fecha_inicio < ${hasta}
    GROUP BY 1`;
  const porMes = new Map(filas.map((f) => [f.mes, f.eventos]));
  return mesesDe(semestre).map((mes) => ({ mes, eventos: porMes.get(mes) ?? 0 }));
}

// ---------------------------------------------------------------------------
// Estudiante
// ---------------------------------------------------------------------------

/** El estado de cada paso de la cadena, para la mini linea del tablero. */
function miniPasos(fila: {
  estado: string;
  pasoActual: number | null;
  tipoTramite: { pasos: { orden: number; rolAprobador: RolUsuario }[] };
  aprobaciones: { paso: number; decision: string }[];
}): MiniPaso[] {
  const abiertos = ['ENVIADA', 'EN_REVISION', 'OBSERVADA'];
  return [...fila.tipoTramite.pasos]
    .sort((a, b) => a.orden - b.orden)
    .map((paso) => {
      const ultima = fila.aprobaciones.filter((a) => a.paso === paso.orden).at(-1);
      let estado: EstadoMiniPaso = 'pendiente';
      if (abiertos.includes(fila.estado) && fila.pasoActual === paso.orden) {
        estado = fila.estado === 'OBSERVADA' ? 'observado' : 'actual';
      } else if (ultima?.decision === 'APROBADA') estado = 'firmado';
      else if (ultima?.decision === 'OMITIDA') estado = 'omitido';
      else if (ultima?.decision === 'RECHAZADA') estado = 'rechazado';
      return { orden: paso.orden, rol: paso.rolAprobador, estado };
    });
}

export async function tableroEstudiante(
  usuario: UsuarioAutenticado,
  ahora = new Date(),
): Promise<TableroEstudiante<Date>> {
  const rango = semestreActual(ahora);

  const participaciones = await prisma.$queryRaw<
    { eventoId: number; tipo: TipoEvento; fecha: Date }[]
  >`
    SELECT DISTINCT e.id AS "eventoId", e.tipo, e.fecha_inicio AS fecha
    FROM participantes pa
    JOIN solicitudes s ON s.id = pa.solicitud_id
    JOIN eventos e ON e.id = s.evento_id
    WHERE pa.usuario_id = ${usuario.id}
      AND s.estado::text = ANY(${ESTADOS_PARTICIPACION}::text[])`;
  const fui = new Set(participaciones.map((p) => p.eventoId));
  const enSemestre = participaciones.filter((p) => p.fecha >= rango.desde && p.fecha < rango.hasta);

  const [solicitudes, eventos, cierres, rank] = await Promise.all([
    prisma.solicitud.findMany({
      where: {
        participantes: { some: { usuarioId: usuario.id } },
        estado: { notIn: ['CERRADA', 'RECHAZADA'] },
      },
      orderBy: [{ actualizadaEn: 'desc' }, { id: 'desc' }],
      take: 4,
      select: {
        id: true,
        codigo: true,
        estado: true,
        pasoActual: true,
        actualizadaEn: true,
        evento: { select: { titulo: true } },
        tipoTramite: {
          select: { nombre: true, pasos: { select: { orden: true, rolAprobador: true } } },
        },
        aprobaciones: { orderBy: { id: 'asc' }, select: { paso: true, decision: true } },
      },
    }),
    prisma.evento.findMany({
      where: { estado: 'VERIFICADO', fechaInicio: { gte: rango.desde, lt: rango.hasta } },
      orderBy: [{ fechaInicio: 'asc' }, { id: 'asc' }],
      take: 40,
      select: { id: true, titulo: true, tipo: true, fechaInicio: true },
    }),
    cierresProximos(ahora),
    ranking(rango, usuario, ahora),
  ]);

  return {
    semestre: rango.semestre,
    participaciones: enSemestre.length,
    cierres,
    tramites: solicitudes.map((s) => ({
      id: s.id,
      codigo: s.codigo,
      estado: s.estado,
      tipo: s.tipoTramite.nombre,
      evento: s.evento?.titulo ?? null,
      pasos: miniPasos(s),
      actualizadaEn: s.actualizadaEn,
    })),
    eventos: eventos.map((e) => ({ ...e, participo: fui.has(e.id) })),
    insignias: calcularInsignias(
      participaciones.map((p) => ({
        tipo: p.tipo,
        fecha: p.fecha,
        semestre: semestreDe(fechaLima(p.fecha)).codigo,
      })),
    ),
    ranking: rank,
  };
}

// ---------------------------------------------------------------------------
// Quien firma
// ---------------------------------------------------------------------------

export async function tableroFirmante(
  usuario: UsuarioAutenticado,
  ahora = new Date(),
): Promise<TableroFirmante<Date>> {
  const desde90 = new Date(ahora.getTime() - 90 * DIA_MS);
  const hoy = fechaLima(ahora);
  const dias: string[] = [];
  for (let i = 6; i >= 0; i -= 1) dias.push(fechaLima(new Date(ahora.getTime() - i * DIA_MS)));
  const desde7 = instanteLima(dias[0] ?? hoy);

  const [bandeja, respuestas, semana, rank] = await Promise.all([
    obtenerBandeja(usuario),
    // Desde que la solicitud llego a mi paso (la firma anterior o el envio) hasta mi
    // decision. Si la anterior fue una observacion, el paso se reinicio cuando el
    // estudiante la reenvio, y ese momento no queda en aprobaciones: se deja fuera.
    prisma.$queryRaw<{ horas: number | null; decisiones: number }[]>`
      WITH mias AS (
        SELECT a.firmada_en,
               s.enviada_en,
               (SELECT b.firmada_en FROM aprobaciones b
                 WHERE b.solicitud_id = a.solicitud_id AND b.id < a.id
                 ORDER BY b.id DESC LIMIT 1) AS anterior,
               (SELECT b.decision FROM aprobaciones b
                 WHERE b.solicitud_id = a.solicitud_id AND b.id < a.id
                 ORDER BY b.id DESC LIMIT 1) AS decision_anterior
        FROM aprobaciones a
        JOIN solicitudes s ON s.id = a.solicitud_id
        WHERE a.aprobador_id = ${usuario.id} AND a.firmada_en >= ${desde90}
      )
      SELECT avg(extract(epoch FROM firmada_en - coalesce(anterior, enviada_en)) / 3600)
               FILTER (WHERE decision_anterior IS DISTINCT FROM 'OBSERVADA'
                       AND coalesce(anterior, enviada_en) IS NOT NULL)::float8 AS horas,
             count(*)::int AS decisiones
      FROM mias`,
    prisma.$queryRaw<{ dia: string; decision: string; total: number }[]>`
      SELECT to_char(a.firmada_en - interval '5 hours', 'YYYY-MM-DD') AS dia,
             a.decision::text AS decision,
             count(*)::int AS total
      FROM aprobaciones a
      WHERE a.aprobador_id = ${usuario.id} AND a.firmada_en >= ${desde7}
      GROUP BY 1, 2`,
    ranking(semestreActual(ahora), usuario, ahora),
  ]);

  const cuenta = (dia: string, decision: string) =>
    semana.find((f) => f.dia === dia && f.decision === decision)?.total ?? 0;

  return {
    pendientes: bandeja.solicitudes.map((s) => ({
      id: s.id,
      codigo: s.codigo,
      tipo: s.tipo.nombre,
      solicitante: `${s.solicitante.nombres} ${s.solicitante.apellidos}`,
      esperaDesde: s.esperaDesde,
      venceEn: s.venceEn,
      semaforo: semaforoDeEspera(s.esperaDesde, s.venceEn, ahora),
    })),
    respuestaHoras: respuestas[0]?.horas ?? null,
    decisiones90: respuestas[0]?.decisiones ?? 0,
    semana: dias.map((dia) => ({
      dia,
      aprobadas: cuenta(dia, 'APROBADA'),
      observadas: cuenta(dia, 'OBSERVADA'),
      rechazadas: cuenta(dia, 'RECHAZADA'),
    })),
    ranking: rank,
  };
}

// ---------------------------------------------------------------------------
// Direccion
// ---------------------------------------------------------------------------

export async function tableroDireccion(
  usuario: UsuarioAutenticado,
  ahora = new Date(),
): Promise<TableroDireccion> {
  const rango = semestreActual(ahora);
  const { desde, hasta } = rango;
  const hoy = fechaLima(ahora);

  const [ciclos, meses, atascos, apoyo, presupuesto, rank] = await Promise.all([
    prisma.$queryRaw<{ ciclo: number | null; estudiantes: number; participantes: number }[]>`
      WITH estudiantes AS (
        SELECT DISTINCT u.id, u.ciclo
        FROM usuarios u
        JOIN roles_usuario r ON r.usuario_id = u.id AND r.rol = 'ESTUDIANTE'
        WHERE u.activo AND (r.vigente_hasta IS NULL OR r.vigente_hasta >= ${hoy}::date)
      ),
      participantes AS (
        SELECT DISTINCT pa.usuario_id
        FROM participantes pa
        JOIN solicitudes s ON s.id = pa.solicitud_id
        JOIN eventos e ON e.id = s.evento_id
        WHERE s.estado::text = ANY(${ESTADOS_PARTICIPACION}::text[])
          AND e.fecha_inicio >= ${desde} AND e.fecha_inicio < ${hasta}
      )
      SELECT es.ciclo::int AS ciclo,
             count(*)::int AS estudiantes,
             count(pa.usuario_id)::int AS participantes
      FROM estudiantes es
      LEFT JOIN participantes pa ON pa.usuario_id = es.id
      GROUP BY es.ciclo
      ORDER BY es.ciclo NULLS LAST`,
    eventosPorMes(rango),
    // Abiertas: en ENVIADA y EN_REVISION espera el rol del paso actual desde
    // paso_iniciado_en; en OBSERVADA espera el estudiante desde la observacion.
    // Las columnas guardan UTC sin zona: el epoch se lee como UTC y la resta se hace aqui.
    prisma.$queryRaw<{ rol: RolUsuario; pendientes: number; desdeEpoch: number }[]>`
      SELECT CASE WHEN s.estado = 'OBSERVADA' THEN 'ESTUDIANTE' ELSE p.rol_aprobador::text END AS rol,
             count(*)::int AS pendientes,
             avg(extract(epoch FROM coalesce(
               CASE WHEN s.estado = 'OBSERVADA'
                 THEN (SELECT max(a.firmada_en) FROM aprobaciones a WHERE a.solicitud_id = s.id)
                 ELSE s.paso_iniciado_en END,
               s.enviada_en)))::float8 AS "desdeEpoch"
      FROM solicitudes s
      JOIN pasos_aprobacion p
        ON p.tipo_tramite_id = s.tipo_tramite_id AND p.orden = s.paso_actual
      WHERE s.estado IN ('ENVIADA', 'EN_REVISION', 'OBSERVADA')
      GROUP BY 1
      ORDER BY 2 DESC, 1`,
    // Lo aprobado: el monto aprobado si se fijo uno; si no, el solicitado.
    prisma.$queryRaw<{ aprobado: string | null; solicitudes: number }[]>`
      SELECT sum(coalesce(s.monto_aprobado, s.monto_solicitado))::text AS aprobado,
             count(*)::int AS solicitudes
      FROM solicitudes s
      JOIN tipos_tramite t ON t.id = s.tipo_tramite_id
      WHERE t.permite_monto
        AND s.estado::text = ANY(${ESTADOS_PARTICIPACION}::text[])
        AND s.enviada_en >= ${desde} AND s.enviada_en < ${hasta}`,
    prisma.presupuesto.findUnique({
      where: { periodo: rango.semestre.codigo },
      select: { montoTotal: true },
    }),
    ranking(rango, usuario, ahora),
  ]);

  const total = ciclos.reduce((suma, c) => suma + c.estudiantes, 0);
  const participantes = ciclos.reduce((suma, c) => suma + c.participantes, 0);
  return {
    semestre: rango.semestre,
    participantes,
    estudiantes: total,
    porCiclo: ciclos.flatMap((c) =>
      c.ciclo === null
        ? []
        : [{ ciclo: c.ciclo, estudiantes: c.estudiantes, participantes: c.participantes }],
    ),
    eventosPorMes: meses,
    atascos: atascos.map((a) => ({
      rol: a.rol,
      pendientes: a.pendientes,
      diasPromedio: Math.round(((ahora.getTime() / 1000 - a.desdeEpoch) / 86400) * 10) / 10,
    })),
    apoyo: {
      aprobado: Number(apoyo[0]?.aprobado ?? 0).toFixed(2),
      solicitudes: apoyo[0]?.solicitudes ?? 0,
      presupuesto: presupuesto ? presupuesto.montoTotal.toFixed(2) : null,
    },
    ranking: rank,
  };
}

// ---------------------------------------------------------------------------
// Comunidad (roles sin tablero propio)
// ---------------------------------------------------------------------------

export async function tableroComunidad(
  usuario: UsuarioAutenticado,
  ahora = new Date(),
): Promise<TableroComunidad<Date>> {
  const rango = semestreActual(ahora);
  const [cierres, meses, rank] = await Promise.all([
    cierresProximos(ahora),
    eventosPorMes(rango),
    ranking(rango, usuario, ahora),
  ]);
  return {
    semestre: rango.semestre,
    eventosSemestre: meses.reduce((suma, m) => suma + m.eventos, 0),
    cierres,
    eventosPorMes: meses,
    ranking: rank,
  };
}
