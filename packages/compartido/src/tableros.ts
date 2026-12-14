/**
 * Tableros del Inicio (el "centro de mando" de cada rol): que tablero ve cada quien, los
 * contratos de respuesta y las reglas puras que api y web comparten (meses del periodo, semaforo
 * de espera, insignias). Sin reloj propio: toda fecha entra por parametro.
 */
import { diasDeEspera } from './aprobaciones.js';
import type { EstadoSolicitud, ModalidadEvento, RolUsuario, TipoEvento } from './enums.js';

// ---------------------------------------------------------------------------
// Que tablero ve cada rol
// ---------------------------------------------------------------------------

/**
 *   direccion   DIRECTOR, DECANO, ADMIN: como va la escuela
 *   firmante    DOCENTE, TUTOR, SECRETARIA: lo que espera su firma
 *   estudiante  ESTUDIANTE: su temporada
 *   comunidad   el resto (PROMOTOR): cierres y ranking de promociones
 * Si alguien tiene varios roles, gana el primero de esa lista.
 */
export const TABLEROS = ['direccion', 'firmante', 'estudiante', 'comunidad'] as const;
export type Tablero = (typeof TABLEROS)[number];

export const ROLES_TABLERO: Record<Exclude<Tablero, 'comunidad'>, readonly RolUsuario[]> = {
  direccion: ['DIRECTOR', 'DECANO', 'ADMIN'],
  firmante: ['DOCENTE', 'TUTOR', 'SECRETARIA'],
  estudiante: ['ESTUDIANTE'],
};

export function tableroDe(roles: readonly RolUsuario[]): Tablero {
  for (const tablero of ['direccion', 'firmante', 'estudiante'] as const) {
    if (ROLES_TABLERO[tablero].some((rol) => roles.includes(rol))) return tablero;
  }
  return 'comunidad';
}

// ---------------------------------------------------------------------------
// Periodo academico (sale de la tabla periodos_academicos, ver periodos.ts)
// ---------------------------------------------------------------------------

/** El periodo vigente tal como lo ven los tableros. */
export interface Semestre {
  /** El nombre del periodo, como en e-UNDAC: "26A", "26B". */
  codigo: string;
  /** Primer y ultimo dia, "AAAA-MM-DD" (dias de Lima). */
  desde: string;
  hasta: string;
}

/** "AAAA-MM" de cada mes que toca el periodo, en orden (puede cruzar de anio). */
export function mesesDe(semestre: Semestre): string[] {
  let anio = Number(semestre.desde.slice(0, 4));
  let mes = Number(semestre.desde.slice(5, 7));
  const fin = semestre.hasta.slice(0, 7);
  const meses: string[] = [];
  for (;;) {
    const actual = `${anio}-${String(mes).padStart(2, '0')}`;
    meses.push(actual);
    if (actual >= fin || meses.length > 36) break;
    mes += 1;
    if (mes > 12) {
      mes = 1;
      anio += 1;
    }
  }
  return meses;
}

/** Promocion de un estudiante: el anio de ingreso, los 4 primeros digitos de su codigo. */
export function promocionDe(codigoAlumno: string | null): string | null {
  const anio = codigoAlumno?.slice(0, 4) ?? '';
  return /^(19|20)\d{2}$/.test(anio) ? anio : null;
}

// ---------------------------------------------------------------------------
// Semaforo de espera (tablero de quien firma)
// ---------------------------------------------------------------------------

export type Semaforo = 'verde' | 'ambar' | 'rojo';

/**
 * Por dias habiles de espera (`diasDeEspera`): verde hasta 2, ambar de 3 a 5 y rojo desde 6. Lo usan la
 * bandeja y el tablero de quien firma, asi que los dos dicen lo mismo.
 */
export function semaforoDeEspera(esperaDesde: Date, ahora: Date): Semaforo {
  const dias = diasDeEspera(esperaDesde, ahora);
  if (dias >= 6) return 'rojo';
  return dias >= 3 ? 'ambar' : 'verde';
}

// ---------------------------------------------------------------------------
// Insignias del estudiante
// ---------------------------------------------------------------------------

export const INSIGNIAS = {
  PRIMER_HACKATON: {
    nombre: 'Primer hackatón',
    descripcion: 'Participaste con permiso aprobado en tu primer hackatón o concurso.',
    meta: 1,
  },
  PRIMER_CONGRESO: {
    nombre: 'Primer congreso',
    descripcion: 'Fuiste con permiso aprobado a tu primer congreso, taller o feria.',
    meta: 1,
  },
  TRES_EN_SEMESTRE: {
    nombre: 'Temporada llena',
    descripcion: 'Tres eventos en un mismo semestre.',
    meta: 3,
  },
} as const;
export type ClaveInsignia = keyof typeof INSIGNIAS;

/** Que tipos de evento cuenta cada insignia "primer ...". */
export const TIPOS_INSIGNIA: Record<'PRIMER_HACKATON' | 'PRIMER_CONGRESO', TipoEvento[]> = {
  PRIMER_HACKATON: ['HACKATON', 'CONCURSO'],
  PRIMER_CONGRESO: ['CONGRESO', 'TALLER', 'FERIA'],
};

/** Una participacion: un evento al que el estudiante fue con un tramite aprobado. */
export interface Participacion<TFecha = string> {
  tipo: TipoEvento;
  fecha: TFecha;
  /** Periodo en que cayo el evento (null si esa fecha no cae en ningun periodo cargado). */
  semestre: string | null;
}

export interface Insignia<TFecha = string> {
  clave: ClaveInsignia;
  obtenidaEn: TFecha | null;
  /** Lo logrado hacia la meta (para TRES_EN_SEMESTRE, el mejor semestre). */
  avance: number;
  meta: number;
}

/** Insignias a partir de las participaciones, en el orden de INSIGNIAS. */
export function calcularInsignias<TFecha extends string | Date>(
  participaciones: Participacion<TFecha>[],
): Insignia<TFecha>[] {
  const ordenadas = [...participaciones].sort(
    (a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime(),
  );
  const primera = (tipos: TipoEvento[]) => ordenadas.find((p) => tipos.includes(p.tipo));

  const porSemestre = new Map<string, Participacion<TFecha>[]>();
  for (const p of ordenadas) {
    if (p.semestre === null) continue;
    porSemestre.set(p.semestre, [...(porSemestre.get(p.semestre) ?? []), p]);
  }
  let mejor = 0;
  let tercera: TFecha | null = null;
  for (const lista of porSemestre.values()) {
    mejor = Math.max(mejor, lista.length);
    const fecha = lista[2]?.fecha;
    if (fecha !== undefined && (tercera === null || new Date(fecha) < new Date(tercera))) {
      tercera = fecha;
    }
  }

  return (Object.keys(INSIGNIAS) as ClaveInsignia[]).map((clave) => {
    const meta = INSIGNIAS[clave].meta;
    if (clave === 'TRES_EN_SEMESTRE') {
      return { clave, obtenidaEn: tercera, avance: Math.min(mejor, meta), meta };
    }
    const hito = primera(TIPOS_INSIGNIA[clave]);
    return { clave, obtenidaEn: hito?.fecha ?? null, avance: hito ? 1 : 0, meta };
  });
}

// ---------------------------------------------------------------------------
// Contratos de respuesta (TFecha: string por JSON en la web, Date en la API)
// ---------------------------------------------------------------------------

/** Ranking amistoso entre promociones (nunca entre personas). */
export interface FilaRanking {
  /** Anio de ingreso, "2023". */
  promocion: string;
  estudiantes: number;
  /** Estudiantes con al menos una participacion en el semestre. */
  participantes: number;
  /** Participaciones (estudiante-evento) del semestre. */
  participaciones: number;
}

export interface Ranking {
  /** null: no hay un periodo academico cargado para hoy (el ranking llega vacio). */
  semestre: string | null;
  filas: FilaRanking[];
  /** Promocion de quien pregunta, para resaltarla (null si no es estudiante). */
  miPromocion: string | null;
}

export interface CierreProximo<TFecha = string> {
  eventoId: number;
  titulo: string;
  tipo: TipoEvento;
  modalidad: ModalidadEvento;
  cierra: TFecha;
}

export type EstadoMiniPaso =
  'firmado' | 'omitido' | 'actual' | 'observado' | 'rechazado' | 'pendiente';

export interface MiniPaso {
  orden: number;
  rol: RolUsuario;
  estado: EstadoMiniPaso;
}

/** El estado de cada paso de la cadena, para la mini linea (tablero y Mis tramites). */
export function miniPasos(fila: {
  estado: string;
  pasoActual: number | null;
  pasos: readonly { orden: number; rolAprobador: RolUsuario }[];
  aprobaciones: readonly { paso: number; decision: string }[];
}): MiniPaso[] {
  const abiertos = ['ENVIADA', 'EN_REVISION', 'OBSERVADA'];
  return [...fila.pasos]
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

export interface TramiteTablero<TFecha = string> {
  id: number;
  codigo: string;
  estado: EstadoSolicitud;
  tipo: string;
  evento: string | null;
  pasos: MiniPaso[];
  actualizadaEn: TFecha;
}

export interface EventoSemestre<TFecha = string> {
  id: number;
  titulo: string;
  tipo: TipoEvento;
  fechaInicio: TFecha;
  /** Quien pregunta fue (o va) con un tramite aprobado. */
  participo: boolean;
}

export interface TableroEstudiante<TFecha = string> {
  /** null: no hay un periodo academico cargado para hoy; las cifras del periodo van en 0. */
  semestre: Semestre | null;
  /** Dato principal: eventos de este semestre con permiso aprobado. */
  participaciones: number;
  cierres: CierreProximo<TFecha>[];
  tramites: TramiteTablero<TFecha>[];
  eventos: EventoSemestre<TFecha>[];
  insignias: Insignia<TFecha>[];
  ranking: Ranking;
}

export interface PendienteFirma<TFecha = string> {
  id: number;
  codigo: string;
  tipo: string;
  solicitante: string;
  esperaDesde: TFecha;
  venceEn: TFecha | null;
  semaforo: Semaforo;
}

export interface TableroFirmante<TFecha = string> {
  /** Dato principal: lo que espera mi firma, lo mas antiguo primero. */
  pendientes: PendienteFirma<TFecha>[];
  /**
   * Horas promedio entre que una solicitud llego a mi paso y mi decision, en los ultimos
   * 90 dias (null si no decidi nada).
   */
  respuestaHoras: number | null;
  decisiones90: number;
  /** Lo que resolvi en los ultimos 7 dias de Lima (hoy incluido), por dia. */
  semana: { dia: string; aprobadas: number; observadas: number; rechazadas: number }[];
  ranking: Ranking;
}

export interface TableroDireccion {
  /** null: no hay un periodo academico cargado para hoy; las cifras del periodo van en 0. */
  semestre: Semestre | null;
  /** Dato principal: estudiantes con al menos un evento este semestre. */
  participantes: number;
  estudiantes: number;
  porCiclo: { ciclo: number; estudiantes: number; participantes: number }[];
  /** Eventos verificados que empiezan en cada mes del semestre ("AAAA-MM"). */
  eventosPorMes: { mes: string; eventos: number }[];
  /**
   * Donde esperan las solicitudes abiertas: el rol del paso actual (o el estudiante, si
   * esta OBSERVADA) y cuantos dias llevan en promedio.
   */
  atascos: { rol: RolUsuario; pendientes: number; diasPromedio: number }[];
  apoyo: {
    /**
     * Soles aprobados este periodo: el monto que fijo la ultima aprobacion de cada solicitud
     * (nunca el solicitado), como texto decimal ("1250.00").
     */
    aprobado: string;
    solicitudes: number;
    /** Presupuesto del semestre, si esta cargado. */
    presupuesto: string | null;
  };
  ranking: Ranking;
}

export interface TableroComunidad<TFecha = string> {
  /** null: no hay un periodo academico cargado para hoy; las cifras del periodo van en 0. */
  semestre: Semestre | null;
  /** Dato principal: eventos verificados que empiezan este semestre. */
  eventosSemestre: number;
  cierres: CierreProximo<TFecha>[];
  eventosPorMes: { mes: string; eventos: number }[];
  ranking: Ranking;
}
