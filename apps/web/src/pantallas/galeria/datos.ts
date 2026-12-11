/**
 * Datos ficticios de la galeria (/ui). Las fechas de los tableros se calculan desde hoy para
 * que las cuentas regresivas y la linea del semestre se vean como en la app.
 */
import {
  semestreDe,
  type EstadoSolicitud,
  type EventoResumen,
  type FirmaSolicitud,
  type PasoTramite,
  type Ranking,
  type TableroComunidad,
  type TableroDireccion,
  type TableroEstudiante,
  type TableroFirmante,
} from '@convoca/compartido';
import { hoyEnLima } from '../../utils/formato';

const base: EventoResumen = {
  id: 1,
  titulo: 'Hackatón Andina de Innovación Minera 2026',
  tipo: 'HACKATON',
  modalidad: 'PRESENCIAL',
  organizador: 'Consorcio Tecnológico de la Sierra Central',
  sede: 'Centro de Convenciones',
  ciudad: 'Huancayo',
  fechaInicio: '2026-12-09T13:00:00Z',
  fechaFin: '2026-12-11T23:00:00Z',
  inscripcionCierra: '2026-12-04T04:59:59Z',
  costo: '0.00',
  moneda: 'PEN',
  otorgaCertificado: true,
  requiereViaje: true,
  aficheUrl: null,
  estado: 'VERIFICADO',
  fuente: null,
  etiquetas: ['mineria'],
};

export const EVENTOS: EventoResumen[] = [
  base,
  {
    ...base,
    id: 2,
    titulo: 'Global Climate Data Hackathon 2027',
    modalidad: 'VIRTUAL',
    organizador: 'Open Climate Collective',
    sede: null,
    ciudad: null,
    fechaInicio: '2027-01-15T14:00:00Z',
    fechaFin: '2027-01-17T23:00:00Z',
    costo: null,
    moneda: 'USD',
    fuente: 'Devpost',
  },
  {
    ...base,
    id: 3,
    tipo: 'CONGRESO',
    titulo: 'Congreso Peruano de Estudiantes de Computación e Informática 2026',
    modalidad: 'HIBRIDO',
    organizador: 'Red Peruana de Escuelas de Computación',
    sede: 'Auditorio central',
    ciudad: 'Arequipa',
    fechaInicio: '2026-12-14T13:00:00Z',
    fechaFin: '2026-12-16T22:00:00Z',
    costo: '150.00',
    estado: 'PENDIENTE',
  },
];

export const PASOS: PasoTramite[] = [
  { orden: 1, rolAprobador: 'TUTOR', obligatorio: true, diasLimite: 3 },
  { orden: 2, rolAprobador: 'SECRETARIA', obligatorio: false, diasLimite: 2 },
  { orden: 3, rolAprobador: 'DIRECTOR', obligatorio: true, diasLimite: 5 },
];
export const tutor = { id: 3, nombres: 'Rosa', apellidos: 'Quispe Huamán' };
export const director = { id: 5, nombres: 'Julio', apellidos: 'Cárdenas Ríos' };
export const FIRMAS: FirmaSolicitud[] = [
  {
    paso: 1,
    decision: 'OBSERVADA',
    comentario: 'Falta la constancia de inscripción del equipo.',
    firmadaEn: '2026-12-01T15:10:00Z',
    aprobador: tutor,
  },
  {
    paso: 1,
    decision: 'APROBADA',
    comentario: null,
    firmadaEn: '2026-12-02T14:00:00Z',
    aprobador: tutor,
  },
  {
    paso: 2,
    decision: 'OMITIDA',
    comentario: 'Sin decisión en 2 días hábiles: el paso opcional se omitió.',
    firmadaEn: '2026-12-04T14:00:00Z',
    aprobador: null,
  },
];

export const ESTADOS: EstadoSolicitud[] = [
  'BORRADOR',
  'ENVIADA',
  'EN_REVISION',
  'OBSERVADA',
  'RECHAZADA',
  'APROBADA',
  'EN_CURSO',
  'CERRADA',
];

const HORA = 3_600_000;
const DIA = 24 * HORA;
/** Un instante relativo a ahora, en ISO. */
export const desdeAhora = (ms: number) => new Date(Date.now() + ms).toISOString();
const diaRelativo = (dias: number) => desdeAhora(dias * DIA).slice(0, 10);

export const SEMESTRE = semestreDe(hoyEnLima());

export const RANKING: Ranking = {
  semestre: SEMESTRE.codigo,
  miPromocion: '2022',
  filas: [
    { promocion: '2025', estudiantes: 14, participantes: 6, participaciones: 8 },
    { promocion: '2026', estudiantes: 10, participantes: 3, participaciones: 3 },
    { promocion: '2021', estudiantes: 17, participantes: 5, participaciones: 7 },
    { promocion: '2023', estudiantes: 22, participantes: 6, participaciones: 6 },
    { promocion: '2024', estudiantes: 19, participantes: 4, participaciones: 5 },
    { promocion: '2020', estudiantes: 12, participantes: 2, participaciones: 2 },
    { promocion: '2019', estudiantes: 9, participantes: 1, participaciones: 1 },
    { promocion: '2022', estudiantes: 22, participantes: 2, participaciones: 2 },
  ],
};

export const RANKING_VACIO: Ranking = { semestre: SEMESTRE.codigo, miPromocion: null, filas: [] };

export const CIERRES: TableroEstudiante['cierres'] = [
  {
    eventoId: 1,
    titulo: 'Hackatón Andina de Innovación Minera 2026',
    tipo: 'HACKATON',
    modalidad: 'PRESENCIAL',
    cierra: desdeAhora(19 * HORA),
  },
  {
    eventoId: 2,
    titulo: 'Global Climate Data Hackathon 2027',
    tipo: 'HACKATON',
    modalidad: 'VIRTUAL',
    cierra: desdeAhora(6 * DIA + 5 * HORA),
  },
  {
    eventoId: 3,
    titulo: 'Congreso Peruano de Estudiantes de Computación',
    tipo: 'CONGRESO',
    modalidad: 'HIBRIDO',
    cierra: desdeAhora(23 * DIA),
  },
];

export const TABLERO_ESTUDIANTE: TableroEstudiante = {
  semestre: SEMESTRE,
  participaciones: 2,
  cierres: CIERRES,
  tramites: [
    {
      id: 11,
      codigo: 'CONGRESO-2026-000014',
      estado: 'EN_REVISION',
      tipo: 'Permiso para congreso',
      evento: 'Congreso Peruano de Estudiantes de Computación',
      actualizadaEn: desdeAhora(-3 * HORA),
      pasos: [
        { orden: 1, rol: 'TUTOR', estado: 'firmado' },
        { orden: 2, rol: 'DIRECTOR', estado: 'actual' },
        { orden: 3, rol: 'DECANO', estado: 'pendiente' },
      ],
    },
    {
      id: 12,
      codigo: 'HACKATON-2026-000031',
      estado: 'OBSERVADA',
      tipo: 'Permiso para hackatón',
      evento: 'Hackatón Andina de Innovación Minera 2026',
      actualizadaEn: desdeAhora(-1 * DIA),
      pasos: [
        { orden: 1, rol: 'TUTOR', estado: 'observado' },
        { orden: 2, rol: 'DIRECTOR', estado: 'pendiente' },
      ],
    },
    {
      id: 13,
      codigo: 'HACKATON-2026-000007',
      estado: 'APROBADA',
      tipo: 'Permiso para hackatón',
      evento: 'UNDAC Code Sprint',
      actualizadaEn: desdeAhora(-12 * DIA),
      pasos: [
        { orden: 1, rol: 'TUTOR', estado: 'firmado' },
        { orden: 2, rol: 'SECRETARIA', estado: 'omitido' },
        { orden: 3, rol: 'DIRECTOR', estado: 'firmado' },
      ],
    },
  ],
  eventos: [
    {
      id: 21,
      titulo: 'UNDAC Code Sprint',
      tipo: 'HACKATON',
      fechaInicio: diaRelativo(-70),
      participo: true,
    },
    {
      id: 22,
      titulo: 'Feria de Robótica',
      tipo: 'FERIA',
      fechaInicio: diaRelativo(-40),
      participo: false,
    },
    {
      id: 23,
      titulo: 'Congreso de Computación',
      tipo: 'CONGRESO',
      fechaInicio: diaRelativo(-8),
      participo: true,
    },
    {
      id: 24,
      titulo: 'Hackatón Andina',
      tipo: 'HACKATON',
      fechaInicio: diaRelativo(4),
      participo: false,
    },
  ],
  insignias: [
    { clave: 'PRIMER_HACKATON', obtenidaEn: diaRelativo(-70), avance: 1, meta: 1 },
    { clave: 'PRIMER_CONGRESO', obtenidaEn: diaRelativo(-8), avance: 1, meta: 1 },
    { clave: 'TRES_EN_SEMESTRE', obtenidaEn: null, avance: 2, meta: 3 },
  ],
  ranking: RANKING,
};

export const TABLERO_FIRMANTE: TableroFirmante = {
  pendientes: [
    {
      id: 31,
      codigo: 'CONGRESO-2026-000014',
      tipo: 'Permiso para congreso',
      solicitante: 'Ana Lucía Ramos Ticse',
      esperaDesde: desdeAhora(-6 * DIA),
      venceEn: desdeAhora(-1 * DIA),
      semaforo: 'rojo',
    },
    {
      id: 32,
      codigo: 'VISITA_TECNICA-2026-000003',
      tipo: 'Visita técnica',
      solicitante: 'Jhon Quispe Huamán',
      esperaDesde: desdeAhora(-2 * DIA),
      venceEn: desdeAhora(1 * DIA),
      semaforo: 'ambar',
    },
    {
      id: 33,
      codigo: 'HACKATON-2026-000040',
      tipo: 'Permiso para hackatón',
      solicitante: 'Rosa Cárdenas Ríos',
      esperaDesde: desdeAhora(-5 * HORA),
      venceEn: desdeAhora(3 * DIA),
      semaforo: 'verde',
    },
  ],
  respuestaHoras: 25,
  decisiones90: 18,
  semana: [
    { dia: diaRelativo(-6), aprobadas: 1, observadas: 0, rechazadas: 0 },
    { dia: diaRelativo(-5), aprobadas: 2, observadas: 1, rechazadas: 0 },
    { dia: diaRelativo(-4), aprobadas: 0, observadas: 0, rechazadas: 0 },
    { dia: diaRelativo(-3), aprobadas: 3, observadas: 0, rechazadas: 1 },
    { dia: diaRelativo(-2), aprobadas: 1, observadas: 1, rechazadas: 0 },
    { dia: diaRelativo(-1), aprobadas: 0, observadas: 0, rechazadas: 0 },
    { dia: diaRelativo(0), aprobadas: 2, observadas: 0, rechazadas: 0 },
  ],
  ranking: RANKING,
};

export const TABLERO_DIRECCION: TableroDireccion = {
  semestre: SEMESTRE,
  participantes: 27,
  estudiantes: 121,
  porCiclo: [
    { ciclo: 2, estudiantes: 10, participantes: 3 },
    { ciclo: 4, estudiantes: 14, participantes: 6 },
    { ciclo: 6, estudiantes: 22, participantes: 1 },
    { ciclo: 8, estudiantes: 24, participantes: 3 },
    { ciclo: 10, estudiantes: 50, participantes: 13 },
  ],
  eventosPorMes: [
    { mes: `${SEMESTRE.desde.slice(0, 4)}-08`, eventos: 1 },
    { mes: `${SEMESTRE.desde.slice(0, 4)}-09`, eventos: 2 },
    { mes: `${SEMESTRE.desde.slice(0, 4)}-10`, eventos: 3 },
    { mes: `${SEMESTRE.desde.slice(0, 4)}-11`, eventos: 2 },
    { mes: `${SEMESTRE.desde.slice(0, 4)}-12`, eventos: 3 },
  ],
  atascos: [
    { rol: 'DIRECTOR', pendientes: 5, diasPromedio: 2.3 },
    { rol: 'TUTOR', pendientes: 5, diasPromedio: 3.8 },
    { rol: 'ESTUDIANTE', pendientes: 4, diasPromedio: 3.1 },
    { rol: 'DOCENTE', pendientes: 3, diasPromedio: 5.1 },
  ],
  apoyo: { aprobado: '1600.00', solicitudes: 2, presupuesto: '15000.00' },
  ranking: RANKING,
};

export const TABLERO_COMUNIDAD: TableroComunidad = {
  semestre: SEMESTRE,
  eventosSemestre: 11,
  cierres: CIERRES,
  eventosPorMes: TABLERO_DIRECCION.eventosPorMes,
  ranking: { ...RANKING, miPromocion: null },
};

/** Los mismos tableros sin datos: como se ven el primer dia del semestre. */
export const TABLERO_ESTUDIANTE_VACIO: TableroEstudiante = {
  ...TABLERO_ESTUDIANTE,
  participaciones: 0,
  cierres: [],
  tramites: [],
  eventos: [],
  insignias: TABLERO_ESTUDIANTE.insignias.map((i) => ({ ...i, obtenidaEn: null, avance: 0 })),
  ranking: RANKING_VACIO,
};

export const TABLERO_FIRMANTE_VACIO: TableroFirmante = {
  pendientes: [],
  respuestaHoras: null,
  decisiones90: 0,
  semana: TABLERO_FIRMANTE.semana.map((d) => ({
    ...d,
    aprobadas: 0,
    observadas: 0,
    rechazadas: 0,
  })),
  ranking: RANKING_VACIO,
};
