import {
  NOMBRES_ROL,
  type AccionDecision,
  type Decision,
  type EstadoSolicitud,
  type RolUsuario,
} from '@convoca/compartido';
import { calcularHashFirma } from '../../dominio/solicitudes/firma.js';
import {
  transicion,
  validarEnvio,
  type PasoCadena,
  type Situacion,
} from '../../dominio/solicitudes/maquina-estados.js';
import { sumarDiasHabiles } from '../../dominio/tiempo-lima.js';
import { AppError } from '../../lib/app-error.js';
import { prisma, transaccion, type ClienteTransaccion } from '../../lib/prisma.js';
import type { UsuarioAutenticado } from '../auth/auth.schema.js';
import { firmaElPaso, firmantesDePaso } from '../auth/auth.service.js';
import { crearAvisos } from '../avisos/avisos.service.js';
import { listarPorVerificar } from '../eventos/eventos.service.js';
import {
  cargarParaEditar,
  contextoDeEnvio,
  obtenerDetalle,
  puedeVerSolicitud,
} from '../solicitudes/solicitudes.service.js';
import type { DetalleSolicitud } from '../solicitudes/solicitudes.schema.js';
import type { Bandeja, DecisionSolicitud } from './aprobaciones.schema.js';

/**
 * La cadena de aprobacion: enviar (y reenviar una OBSERVADA), decidir cada paso, la bandeja
 * de quien firma y el vencimiento de los pasos opcionales. La maquina de estados
 * (dominio/solicitudes/maquina-estados.ts) decide si cada accion procede; aqui se persiste
 * el resultado, todo en una sola transaccion:
 *   - una fila nueva en aprobaciones (solo insercion), con su hash encadenado;
 *   - estado, paso actual y desde cuando espera ese paso;
 *   - avisos APP para los participantes y para quien firma el paso siguiente.
 */

const EN_REVISION: readonly EstadoSolicitud[] = ['ENVIADA', 'EN_REVISION'];

const DECISION: Record<AccionDecision, Decision> = {
  APROBAR: 'APROBADA',
  OBSERVAR: 'OBSERVADA',
  RECHAZAR: 'RECHAZADA',
};
const TRANSICION = { APROBAR: 'aprobar', OBSERVAR: 'observar', RECHAZAR: 'rechazar' } as const;

// ---------------------------------------------------------------------------
// Piezas comunes
// ---------------------------------------------------------------------------

const selectCadena = {
  id: true,
  codigo: true,
  estado: true,
  pasoActual: true,
  pasoIniciadoEn: true,
  solicitanteId: true,
  docenteResponsableId: true,
  solicitante: { select: { nombres: true, apellidos: true } },
  tipoTramite: {
    select: {
      nombre: true,
      pasos: {
        orderBy: { orden: 'asc' },
        select: { orden: true, rolAprobador: true, obligatorio: true, diasLimite: true },
      },
    },
  },
  participantes: { select: { usuarioId: true } },
} as const;

type FilaCadena = NonNullable<Awaited<ReturnType<typeof leerCadena>>>;

/** Lee la solicitud con la fila ya bloqueada (FOR UPDATE) por la transaccion. */
async function leerCadena(tx: ClienteTransaccion, id: number) {
  await tx.$queryRaw`SELECT 1 FROM solicitudes WHERE id = ${id} FOR UPDATE`;
  return tx.solicitud.findUnique({ where: { id }, select: selectCadena });
}

const pasosDe = (fila: FilaCadena): PasoCadena[] => fila.tipoTramite.pasos;
const pasoDe = (fila: FilaCadena, orden: number | null) =>
  fila.tipoTramite.pasos.find((p) => p.orden === orden);

/** Niveles ya pasados (aprobados u omitidos): lo que la maquina llama `firmas`. */
async function situacionDe(tx: ClienteTransaccion, fila: FilaCadena): Promise<Situacion> {
  const pasadas = await tx.aprobacion.findMany({
    where: { solicitudId: fila.id, decision: { in: ['APROBADA', 'OMITIDA'] } },
    orderBy: { id: 'asc' },
    select: { paso: true },
  });
  return {
    estado: fila.estado,
    pasoActual: fila.pasoActual,
    firmas: [...new Set(pasadas.map((a) => a.paso))],
  };
}

/** Inserta la decision encadenando su hash con el de la fila anterior de la solicitud. */
async function registrarFirma(
  tx: ClienteTransaccion,
  firma: {
    solicitudId: number;
    paso: number;
    aprobadorId: number | null;
    decision: Decision;
    comentario: string | null;
    firmadaEn: Date;
  },
): Promise<void> {
  const anterior = await tx.aprobacion.findFirst({
    where: { solicitudId: firma.solicitudId },
    orderBy: { id: 'desc' },
    select: { hashFirma: true },
  });
  await tx.aprobacion.create({
    data: { ...firma, hashFirma: calcularHashFirma(anterior?.hashFirma ?? null, firma) },
  });
}

/** Persiste la situacion nueva. El plazo del paso corre desde que llega a el. */
async function guardarSituacion(
  tx: ClienteTransaccion,
  id: number,
  nueva: Situacion,
  ahora: Date,
  extra: { enviadaEn?: Date } = {},
): Promise<void> {
  await tx.solicitud.update({
    where: { id },
    data: {
      estado: nueva.estado,
      pasoActual: nueva.pasoActual,
      pasoIniciadoEn: EN_REVISION.includes(nueva.estado) ? ahora : null,
      ...extra,
    },
  });
}

const nombreDe = (p: { nombres: string; apellidos: string }): string =>
  `${p.nombres} ${p.apellidos}`;

/**
 * Avisos de un cambio de situacion:
 *   - a los participantes (menos quien actuo): que paso con su solicitud;
 *   - si quedo esperando un paso: a quienes lo firman, que les toca.
 */
async function avisar(
  tx: ClienteTransaccion,
  fila: FilaCadena,
  nueva: Situacion,
  mensaje: { titulo: string; cuerpo: string } | null,
  actorId: number | null,
): Promise<void> {
  // Quien todavia no tiene cuenta no recibe avisos en la app.
  const participantes = [
    fila.solicitanteId,
    ...fila.participantes.flatMap((p) => (p.usuarioId === null ? [] : [p.usuarioId])),
  ];
  if (mensaje) {
    await crearAvisos(tx, {
      usuarioIds: participantes.filter((id) => id !== actorId),
      ...mensaje,
      enlace: `/tramites/${fila.id}`,
    });
  }

  const paso = pasoDe(fila, nueva.pasoActual);
  if (!paso || !EN_REVISION.includes(nueva.estado)) return;
  const firmantes = await firmantesDePaso(paso.rolAprobador, fila.docenteResponsableId);
  await crearAvisos(tx, {
    usuarioIds: firmantes.filter((id) => id !== actorId),
    titulo: 'Tienes una solicitud por revisar',
    cuerpo: `${fila.codigo} · ${fila.tipoTramite.nombre} de ${nombreDe(fila.solicitante)}.`,
    enlace: `/bandeja/${fila.id}`,
  });
}

function quienSigue(fila: FilaCadena, situacion: Situacion): string {
  const paso = pasoDe(fila, situacion.pasoActual);
  return paso ? `Ahora la revisa ${NOMBRES_ROL[paso.rolAprobador]}.` : '';
}

// ---------------------------------------------------------------------------
// Enviar y reenviar
// ---------------------------------------------------------------------------

/**
 * BORRADOR -> ENVIADA, u OBSERVADA -> vuelve al paso que observo. En los dos casos se
 * valida el formulario completo. Solo el solicitante: 404 / 403 / 409 como al editar.
 */
export async function enviar(id: number, usuario: UsuarioAutenticado): Promise<DetalleSolicitud> {
  const ahora = new Date();
  await transaccion(async (tx) => {
    const { estado } = await cargarParaEditar(tx, id, usuario, 'enviar');
    const fila = await leerCadena(tx, id);
    if (!fila) throw AppError.noEncontrado('Solicitud no encontrada');

    const contexto = await contextoDeEnvio(id, tx);
    let nueva: Situacion;
    if (estado === 'BORRADOR') {
      nueva = transicion(await situacionDe(tx, fila), 'enviar', contexto);
      await guardarSituacion(tx, id, nueva, ahora, { enviadaEn: ahora });
      await avisar(
        tx,
        fila,
        nueva,
        { titulo: `Se envió la solicitud ${fila.codigo}`, cuerpo: quienSigue(fila, nueva) },
        usuario.id,
      );
    } else {
      validarEnvio(contexto);
      nueva = transicion(await situacionDe(tx, fila), 'reenviar', {});
      await guardarSituacion(tx, id, nueva, ahora);
      await avisar(
        tx,
        fila,
        nueva,
        {
          titulo: `Se reenvió la solicitud ${fila.codigo}`,
          cuerpo: `Con las correcciones. ${quienSigue(fila, nueva)}`,
        },
        usuario.id,
      );
    }
  });
  return obtenerDetalle(id, usuario);
}

// ---------------------------------------------------------------------------
// Decidir
// ---------------------------------------------------------------------------

function mensajeDecision(
  fila: FilaCadena,
  decision: Decision,
  nueva: Situacion,
  firmante: string,
  comentario: string,
): { titulo: string; cuerpo: string } {
  switch (decision) {
    case 'OBSERVADA':
      return {
        titulo: `Tu solicitud ${fila.codigo} tiene observaciones`,
        cuerpo: `${firmante}: «${comentario}» Corrígela y vuelve a enviarla.`,
      };
    case 'RECHAZADA':
      return {
        titulo: `Tu solicitud ${fila.codigo} fue rechazada`,
        cuerpo: `${firmante}: «${comentario}»`,
      };
    default:
      return nueva.estado === 'APROBADA'
        ? {
            titulo: `Tu solicitud ${fila.codigo} fue aprobada`,
            cuerpo: `${fila.tipoTramite.nombre}: firmaron todos los pasos.`,
          }
        : {
            titulo: `Tu solicitud ${fila.codigo} avanzó`,
            cuerpo: `${firmante} la aprobó. ${quienSigue(fila, nueva)}`,
          };
  }
}

/**
 * Decision de quien firma el paso actual. Orden de los errores:
 *   404 no ve la solicitud;
 *   409 ya decidio en ella y ya no le toca (decidir dos veces, o tarde);
 *   403 no le toca firmar el paso actual;
 *   400/409 de la maquina (comentario vacio, transicion invalida).
 */
export async function decidir(
  id: number,
  { accion, comentario }: DecisionSolicitud,
  usuario: UsuarioAutenticado,
): Promise<DetalleSolicitud> {
  if (!(await puedeVerSolicitud(id, usuario))) {
    throw AppError.noEncontrado('Solicitud no encontrada');
  }
  const ahora = new Date();
  await transaccion(async (tx) => {
    const fila = await leerCadena(tx, id);
    if (!fila) throw AppError.noEncontrado('Solicitud no encontrada');

    const paso = EN_REVISION.includes(fila.estado) ? pasoDe(fila, fila.pasoActual) : undefined;
    if (!paso || !firmaElPaso(usuario, paso.rolAprobador, fila.docenteResponsableId)) {
      const yaDecidio = await tx.aprobacion.count({
        where: { solicitudId: id, aprobadorId: usuario.id },
      });
      if (yaDecidio > 0) {
        throw new AppError(
          409,
          'YA_DECIDIDA',
          'Ya registraste tu decisión: esta solicitud ya no espera tu firma',
        );
      }
      throw AppError.prohibido('Esta solicitud no espera tu firma');
    }

    const decision = DECISION[accion];
    const situacion = await situacionDe(tx, fila);
    const nueva =
      accion === 'APROBAR'
        ? transicion(situacion, 'aprobar', { pasos: pasosDe(fila) })
        : transicion(situacion, TRANSICION[accion], { comentario });

    await registrarFirma(tx, {
      solicitudId: id,
      paso: paso.orden,
      aprobadorId: usuario.id,
      decision,
      comentario: comentario === '' ? null : comentario,
      firmadaEn: ahora,
    });
    await guardarSituacion(tx, id, nueva, ahora);

    const firmante = await tx.usuario.findUniqueOrThrow({
      where: { id: usuario.id },
      select: { nombres: true, apellidos: true },
    });
    await avisar(
      tx,
      fila,
      nueva,
      mensajeDecision(fila, decision, nueva, nombreDe(firmante), comentario),
      usuario.id,
    );
  });
  return obtenerDetalle(id, usuario);
}

// ---------------------------------------------------------------------------
// Pasos opcionales vencidos
// ---------------------------------------------------------------------------

/** Cuando vence un paso que empezo en `desde`; null si no tiene plazo. */
export function vencimiento(desde: Date | null, diasLimite: number | null): Date | null {
  return desde === null || diasLimite === null ? null : sumarDiasHabiles(desde, diasLimite);
}

/**
 * Omite los pasos OPCIONALES cuyo plazo (dias habiles desde que llegaron al paso) vencio
 * a la fecha `ahora`, con su fila en aprobaciones firmada por el sistema (aprobador
 * nulo, decision OMITIDA), y avanza cada solicitud. Cada una en su propia transaccion:
 * si una falla, las demas siguen. Devuelve cuantas avanzaron. No mira el reloj: quien la
 * llama pasa la fecha (el intervalo de la API, o un test).
 */
export async function vencerPasosOpcionales(ahora: Date): Promise<number> {
  const candidatas = await prisma.$queryRaw<
    { id: number; pasoIniciadoEn: Date; diasLimite: number }[]
  >`
    SELECT s.id, s.paso_iniciado_en AS "pasoIniciadoEn", p.dias_limite AS "diasLimite"
    FROM solicitudes s
    JOIN pasos_aprobacion p
      ON p.tipo_tramite_id = s.tipo_tramite_id AND p.orden = s.paso_actual
    WHERE s.estado IN ('ENVIADA', 'EN_REVISION')
      AND p.obligatorio = false
      AND p.dias_limite IS NOT NULL
      AND s.paso_iniciado_en IS NOT NULL
      AND s.paso_iniciado_en <= ${ahora}`;

  let avanzadas = 0;
  for (const c of candidatas) {
    const vence = vencimiento(c.pasoIniciadoEn, c.diasLimite);
    if (vence === null || vence > ahora) continue;
    try {
      if (await omitirPaso(c.id, c.pasoIniciadoEn, ahora)) avanzadas += 1;
    } catch (error) {
      console.error(`[aprobaciones] no se pudo omitir el paso de la solicitud ${c.id}`, error);
    }
  }
  return avanzadas;
}

async function omitirPaso(id: number, esperabaDesde: Date, ahora: Date): Promise<boolean> {
  return transaccion(async (tx) => {
    const fila = await leerCadena(tx, id);
    // Alguien decidio entre la consulta y el bloqueo: ya no hay nada que omitir.
    if (!fila || fila.pasoIniciadoEn?.getTime() !== esperabaDesde.getTime()) return false;
    const paso = pasoDe(fila, fila.pasoActual);
    if (!paso || paso.diasLimite === null) return false;

    const nueva = transicion(await situacionDe(tx, fila), 'omitir', { pasos: pasosDe(fila) });
    const motivo = `Sin decisión en ${paso.diasLimite} días hábiles: el paso opcional se omitió.`;
    await registrarFirma(tx, {
      solicitudId: id,
      paso: paso.orden,
      aprobadorId: null,
      decision: 'OMITIDA',
      comentario: motivo,
      firmadaEn: ahora,
    });
    await guardarSituacion(tx, id, nueva, ahora);
    await avisar(
      tx,
      fila,
      nueva,
      {
        titulo:
          nueva.estado === 'APROBADA'
            ? `Tu solicitud ${fila.codigo} fue aprobada`
            : `Tu solicitud ${fila.codigo} avanzó`,
        cuerpo: `${NOMBRES_ROL[paso.rolAprobador]}: ${motivo} ${quienSigue(fila, nueva)}`.trim(),
      },
      null,
    );
    return true;
  });
}

// ---------------------------------------------------------------------------
// Bandeja
// ---------------------------------------------------------------------------

const ROLES_DOCENTE: readonly RolUsuario[] = ['TUTOR', 'DOCENTE'];

/**
 * Lo que me toca firmar: solicitudes en revision cuyo paso actual es mio (ver
 * firmaElPaso), las que esperan hace mas tiempo primero. A DIRECTOR, ademas, los eventos
 * PENDIENTES de verificar.
 */
export async function obtenerBandeja(usuario: UsuarioAutenticado): Promise<Bandeja> {
  const esDocente = usuario.roles.some((r) => ROLES_DOCENTE.includes(r));
  const otrosRoles = usuario.roles.filter((r) => !ROLES_DOCENTE.includes(r));

  const ids = await prisma.$queryRaw<{ id: number }[]>`
    SELECT s.id
    FROM solicitudes s
    JOIN pasos_aprobacion p
      ON p.tipo_tramite_id = s.tipo_tramite_id AND p.orden = s.paso_actual
    WHERE s.estado IN ('ENVIADA', 'EN_REVISION')
      AND (
        (p.rol_aprobador IN ('TUTOR', 'DOCENTE')
          AND ${esDocente} AND s.docente_responsable_id = ${usuario.id})
        OR p.rol_aprobador::text = ANY(${otrosRoles}::text[])
      )
    ORDER BY s.paso_iniciado_en ASC NULLS LAST, s.id ASC`;

  const filas = await prisma.solicitud.findMany({
    where: { id: { in: ids.map((f) => f.id) } },
    select: {
      id: true,
      codigo: true,
      estado: true,
      pasoActual: true,
      pasoIniciadoEn: true,
      enviadaEn: true,
      creadaEn: true,
      solicitante: { select: { id: true, nombres: true, apellidos: true } },
      evento: { select: { id: true, titulo: true } },
      tipoTramite: {
        select: {
          codigo: true,
          nombre: true,
          pasos: {
            select: { orden: true, rolAprobador: true, obligatorio: true, diasLimite: true },
          },
        },
      },
      _count: { select: { participantes: true } },
    },
  });
  const orden = new Map(ids.map((f, i) => [f.id, i]));
  filas.sort((a, b) => (orden.get(a.id) ?? 0) - (orden.get(b.id) ?? 0));

  const solicitudes = filas.flatMap((f) => {
    const paso = f.tipoTramite.pasos.find((p) => p.orden === f.pasoActual);
    if (!paso || f.pasoActual === null) return [];
    const esperaDesde = f.pasoIniciadoEn ?? f.enviadaEn ?? f.creadaEn;
    return [
      {
        id: f.id,
        codigo: f.codigo,
        estado: f.estado,
        pasoActual: f.pasoActual,
        paso: {
          rolAprobador: paso.rolAprobador,
          obligatorio: paso.obligatorio,
          diasLimite: paso.diasLimite,
        },
        esperaDesde,
        venceEn: vencimiento(esperaDesde, paso.diasLimite),
        tipo: { codigo: f.tipoTramite.codigo, nombre: f.tipoTramite.nombre },
        solicitante: f.solicitante,
        evento: f.evento,
        participantes: f._count.participantes,
      },
    ];
  });

  const eventos = usuario.roles.includes('DIRECTOR') ? await listarPorVerificar() : [];
  return { solicitudes, eventos };
}
