/**
 * Semilla de desarrollo. Idempotente: se puede correr N veces y deja la base en
 * el mismo estado (upsert por codigo / email / claves unicas).
 *
 * Uso: make seed   (o: cd apps/api && npx prisma db seed)
 */
import { PrismaPg } from '@prisma/adapter-pg';
import {
  EstadoEvento,
  ModalidadEvento,
  PrismaClient,
  RolUsuario,
  TipoEvento,
  TipoFuente,
} from '../src/generated/prisma/client.js';
import { hashPassword } from '../src/lib/password.js';
import { normalizarEtiqueta } from '../src/lib/texto.js';

if (process.env.NODE_ENV === 'production') {
  console.error('La semilla crea usuarios con contrasena conocida: no se ejecuta en produccion.');
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('Falta DATABASE_URL');
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

export const PASSWORD_PRUEBAS = 'Convoca2026!';
const PERIODO_ACTUAL = '2026-II';
const CICLO_ACTUAL = 7;
const INICIO_VIGENCIA = new Date('2026-01-01');

// ---------------------------------------------------------------------------
// 1. Tipos de tramite
// ---------------------------------------------------------------------------

type TipoCampo = 'texto' | 'numero' | 'fecha' | 'seleccion' | 'archivo';

// `type` y no `interface`: Prisma exige que los valores Json tengan firma de indice.
type Opcion = {
  valor: string;
  etiqueta: string;
};

type Campo = {
  clave: string;
  etiqueta: string;
  tipo: TipoCampo;
  obligatorio: boolean;
  opciones?: Opcion[];
};

interface DefinicionTramite {
  codigo: string;
  nombre: string;
  descripcion: string;
  requiereEvento: boolean;
  esGrupal: boolean;
  permiteMonto: boolean;
  generaConstancia: boolean;
  cadena: { rol: RolUsuario; diasLimite: number }[];
  campos: Campo[];
}

const texto = (clave: string, etiqueta: string, obligatorio = true): Campo => ({
  clave,
  etiqueta,
  tipo: 'texto',
  obligatorio,
});
const numero = (clave: string, etiqueta: string, obligatorio = true): Campo => ({
  clave,
  etiqueta,
  tipo: 'numero',
  obligatorio,
});
const fecha = (clave: string, etiqueta: string, obligatorio = true): Campo => ({
  clave,
  etiqueta,
  tipo: 'fecha',
  obligatorio,
});
const archivo = (clave: string, etiqueta: string, obligatorio = true): Campo => ({
  clave,
  etiqueta,
  tipo: 'archivo',
  obligatorio,
});
const seleccion = (
  clave: string,
  etiqueta: string,
  opciones: [string, string][],
  obligatorio = true,
): Campo => ({
  clave,
  etiqueta,
  tipo: 'seleccion',
  obligatorio,
  opciones: opciones.map(([valor, etiquetaOpcion]) => ({ valor, etiqueta: etiquetaOpcion })),
});

const SI_NO: [string, string][] = [
  ['SI', 'Si'],
  ['NO', 'No'],
];

const { TUTOR, DIRECTOR, DECANO, DOCENTE } = RolUsuario;

const TRAMITES: DefinicionTramite[] = [
  {
    codigo: 'HACKATON',
    nombre: 'Permiso para participar en hackaton',
    descripcion:
      'Autorizacion para que un equipo de estudiantes participe en una hackaton, con justificacion de las clases que se pierdan.',
    requiereEvento: true,
    esGrupal: true,
    permiteMonto: false,
    generaConstancia: true,
    cadena: [
      { rol: TUTOR, diasLimite: 3 },
      { rol: DIRECTOR, diasLimite: 3 },
    ],
    campos: [
      texto('nombreEquipo', 'Nombre del equipo'),
      texto('retoElegido', 'Reto o categoria en la que compiten', false),
      texto('propuesta', 'Breve descripcion de la propuesta', false),
      fecha('fechaSalida', 'Fecha de salida'),
      fecha('fechaRetorno', 'Fecha de retorno'),
      seleccion('requiereJustificacion', 'Necesitan justificacion de inasistencias', SI_NO),
      archivo('constanciaInscripcion', 'Constancia de inscripcion en el evento'),
    ],
  },
  {
    codigo: 'CONGRESO',
    nombre: 'Permiso para asistir o exponer en congreso',
    descripcion:
      'Autorizacion para participar en un congreso academico como ponente, presentador de poster o asistente.',
    requiereEvento: true,
    esGrupal: false,
    permiteMonto: false,
    generaConstancia: true,
    cadena: [
      { rol: TUTOR, diasLimite: 3 },
      { rol: DIRECTOR, diasLimite: 3 },
      { rol: DECANO, diasLimite: 5 },
    ],
    campos: [
      seleccion('tipoParticipacion', 'Tipo de participacion', [
        ['PONENTE', 'Ponente'],
        ['POSTER', 'Presentacion de poster'],
        ['ASISTENTE', 'Asistente'],
      ]),
      texto('tituloPonencia', 'Titulo de la ponencia o poster', false),
      texto('lineaInvestigacion', 'Linea de investigacion', false),
      fecha('fechaSalida', 'Fecha de salida'),
      fecha('fechaRetorno', 'Fecha de retorno'),
      archivo('cartaAceptacion', 'Carta de aceptacion del comite organizador', false),
      archivo('resumen', 'Resumen (abstract) de la ponencia', false),
    ],
  },
  {
    codigo: 'VISITA_TECNICA',
    nombre: 'Visita tecnica a empresa',
    descripcion:
      'Solicitud de un docente con su grupo de estudiantes para visitar una empresa o institucion vinculada a un curso.',
    requiereEvento: false,
    esGrupal: true,
    permiteMonto: false,
    generaConstancia: true,
    cadena: [
      { rol: DOCENTE, diasLimite: 2 },
      { rol: DIRECTOR, diasLimite: 3 },
      { rol: DECANO, diasLimite: 5 },
    ],
    campos: [
      texto('empresa', 'Empresa o institucion a visitar'),
      texto('direccionEmpresa', 'Direccion de la empresa'),
      texto('contactoEmpresa', 'Persona de contacto en la empresa'),
      texto('cursoVinculado', 'Curso al que se vincula la visita'),
      texto('objetivo', 'Objetivo academico de la visita'),
      fecha('fechaVisita', 'Fecha de la visita'),
      seleccion('transporte', 'Transporte', [
        ['BUS_UNIVERSIDAD', 'Bus de la universidad'],
        ['TRANSPORTE_CONTRATADO', 'Transporte contratado'],
        ['TRANSPORTE_PUBLICO', 'Transporte publico'],
        ['PROPIO', 'Movilidad propia'],
      ]),
      archivo('cartaEmpresa', 'Carta de aceptacion de la empresa', false),
    ],
  },
  {
    codigo: 'MOVILIDAD',
    nombre: 'Movilidad estudiantil',
    descripcion:
      'Postulacion para cursar un semestre en otra universidad nacional o extranjera con convalidacion de cursos.',
    requiereEvento: false,
    esGrupal: false,
    permiteMonto: false,
    generaConstancia: true,
    cadena: [
      { rol: TUTOR, diasLimite: 5 },
      { rol: DIRECTOR, diasLimite: 5 },
      { rol: DECANO, diasLimite: 7 },
    ],
    campos: [
      texto('universidadDestino', 'Universidad de destino'),
      texto('paisDestino', 'Pais de destino'),
      seleccion('ambito', 'Ambito', [
        ['NACIONAL', 'Nacional'],
        ['INTERNACIONAL', 'Internacional'],
      ]),
      seleccion('semestre', 'Semestre de movilidad', [
        ['2027-I', '2027-I'],
        ['2027-II', '2027-II'],
      ]),
      texto('programa', 'Programa o convenio de movilidad', false),
      texto('cursosConvalidar', 'Cursos que se proponen convalidar'),
      archivo('cartaAceptacion', 'Carta de aceptacion de la universidad de destino'),
      archivo('recordAcademico', 'Record academico'),
    ],
  },
  {
    codigo: 'PRACTICAS',
    nombre: 'Practicas pre-profesionales',
    descripcion:
      'Registro y autorizacion de practicas pre-profesionales en una empresa o institucion.',
    requiereEvento: false,
    esGrupal: false,
    permiteMonto: false,
    generaConstancia: true,
    cadena: [
      { rol: TUTOR, diasLimite: 3 },
      { rol: DIRECTOR, diasLimite: 5 },
    ],
    campos: [
      texto('empresa', 'Empresa o institucion'),
      texto('ruc', 'RUC de la empresa'),
      texto('area', 'Area donde realizara las practicas'),
      texto('supervisor', 'Nombre del supervisor en la empresa'),
      texto('correoSupervisor', 'Correo del supervisor'),
      fecha('fechaInicio', 'Fecha de inicio'),
      fecha('fechaFin', 'Fecha de fin'),
      numero('horasSemanales', 'Horas semanales'),
      archivo('cartaAceptacion', 'Carta de aceptacion de la empresa'),
      archivo('planPracticas', 'Plan de practicas', false),
    ],
  },
  {
    codigo: 'APOYO_ECONOMICO',
    nombre: 'Apoyo economico para participacion',
    descripcion:
      'Solicitud de financiamiento (pasajes, inscripcion, hospedaje o viaticos) para participar en un evento, una visita tecnica o una movilidad.',
    // Sin evento obligatorio: tambien se pide apoyo para visitas tecnicas y movilidad,
    // que no tienen un evento asociado.
    requiereEvento: false,
    esGrupal: true,
    permiteMonto: true,
    generaConstancia: false,
    cadena: [
      { rol: DIRECTOR, diasLimite: 5 },
      { rol: DECANO, diasLimite: 7 },
    ],
    campos: [
      seleccion('concepto', 'Concepto principal', [
        ['PASAJES', 'Pasajes'],
        ['INSCRIPCION', 'Inscripcion'],
        ['HOSPEDAJE', 'Hospedaje'],
        ['VIATICOS', 'Viaticos'],
        ['OTRO', 'Otro'],
      ]),
      texto('justificacion', 'Justificacion del apoyo solicitado'),
      texto('otrasFuentes', 'Otras fuentes de financiamiento', false),
      archivo('cotizacion', 'Cotizacion o proforma'),
    ],
  },
  {
    codigo: 'JUSTIFICACION',
    nombre: 'Justificacion de inasistencia',
    descripcion: 'Justificacion de inasistencia a clases ante el docente del curso.',
    requiereEvento: false,
    esGrupal: false,
    permiteMonto: false,
    generaConstancia: false,
    cadena: [{ rol: DOCENTE, diasLimite: 3 }],
    campos: [
      seleccion('motivo', 'Motivo', [
        ['EVENTO_ACADEMICO', 'Evento academico'],
        ['SALUD', 'Salud'],
        ['FAMILIAR', 'Familiar'],
        ['OTRO', 'Otro'],
      ]),
      fecha('fechaInicio', 'Desde'),
      fecha('fechaFin', 'Hasta'),
      texto('detalle', 'Detalle del motivo'),
      archivo('sustento', 'Documento de sustento'),
    ],
  },
];

async function sembrarTramites(): Promise<void> {
  for (const { cadena, campos, ...tramite } of TRAMITES) {
    const datos = { ...tramite, esquemaCampos: campos, activo: true };
    const tipo = await prisma.tipoTramite.upsert({
      where: { codigo: tramite.codigo },
      create: datos,
      update: datos,
    });

    for (const [indice, paso] of cadena.entries()) {
      const orden = indice + 1;
      const valores = { rolAprobador: paso.rol, diasLimite: paso.diasLimite, obligatorio: true };
      await prisma.pasoAprobacion.upsert({
        where: { tipoTramiteId_orden: { tipoTramiteId: tipo.id, orden } },
        create: { tipoTramiteId: tipo.id, orden, ...valores },
        update: valores,
      });
    }
    // Si la cadena se acorto desde la ultima corrida, se quitan los pasos sobrantes.
    await prisma.pasoAprobacion.deleteMany({
      where: { tipoTramiteId: tipo.id, orden: { gt: cadena.length } },
    });
  }
  console.log(`  tipos de tramite: ${TRAMITES.length}`);
}

// ---------------------------------------------------------------------------
// 2. Usuarios (uno por rol)
// ---------------------------------------------------------------------------

interface DefinicionUsuario {
  rol: RolUsuario;
  /** Por defecto <rol>@convoca.test; los usuarios adicionales de un rol lo fijan. */
  email?: string;
  nombres: string;
  apellidos: string;
  codigoAlumno?: string;
  ciclo?: number;
  telefono?: string;
}

const USUARIOS: DefinicionUsuario[] = [
  {
    rol: RolUsuario.ESTUDIANTE,
    nombres: 'Luis Alberto',
    apellidos: 'Quispe Huaman',
    codigoAlumno: '2021100045',
    ciclo: CICLO_ACTUAL,
    telefono: '987654321',
  },
  {
    rol: RolUsuario.PROMOTOR,
    nombres: 'Carmen Rosa',
    apellidos: 'Ticse Ramos',
    codigoAlumno: '2020100112',
    ciclo: 9,
    telefono: '987654322',
  },
  { rol: RolUsuario.DOCENTE, nombres: 'Jorge Luis', apellidos: 'Espinoza Rojas' },
  { rol: RolUsuario.TUTOR, nombres: 'Maria Elena', apellidos: 'Cardenas Soto' },
  // Segundo tutor: no es docente responsable de ninguna solicitud sembrada, sirve para
  // comprobar que un tutor solo firma las solicitudes donde es el responsable.
  {
    rol: RolUsuario.TUTOR,
    email: 'tutor2@convoca.test',
    nombres: 'Pedro Pablo',
    apellidos: 'Huaringa Lazo',
  },
  { rol: RolUsuario.DIRECTOR, nombres: 'Raul Antonio', apellidos: 'Meza Villanueva' },
  { rol: RolUsuario.DECANO, nombres: 'Victor Hugo', apellidos: 'Palacios Rios' },
  { rol: RolUsuario.SECRETARIA, nombres: 'Rosa Isabel', apellidos: 'Galarza Ponce' },
  { rol: RolUsuario.ADMIN, nombres: 'Administrador', apellidos: 'Convoca' },
];

const emailDe = (rol: RolUsuario): string => `${rol.toLowerCase()}@convoca.test`;

async function sembrarUsuarios(): Promise<Map<RolUsuario, number>> {
  const ids = new Map<RolUsuario, number>();
  const passwordHash = await hashPassword(PASSWORD_PRUEBAS);

  for (const { rol, ...persona } of USUARIOS) {
    const email = persona.email ?? emailDe(rol);
    const datos = {
      nombres: persona.nombres,
      apellidos: persona.apellidos,
      codigoAlumno: persona.codigoAlumno ?? null,
      ciclo: persona.ciclo ?? null,
      telefono: persona.telefono ?? null,
      passwordHash,
      activo: true,
    };
    const usuario = await prisma.usuario.upsert({
      where: { email },
      create: { email, ...datos },
      update: datos,
    });
    await prisma.rolAsignado.upsert({
      where: {
        usuarioId_rol_vigenteDesde: {
          usuarioId: usuario.id,
          rol,
          vigenteDesde: INICIO_VIGENCIA,
        },
      },
      create: { usuarioId: usuario.id, rol, vigenteDesde: INICIO_VIGENCIA },
      update: { vigenteHasta: null },
    });
    // El mapa por rol apunta al usuario principal de cada rol.
    if (!persona.email) ids.set(rol, usuario.id);
  }
  console.log(`  usuarios: ${USUARIOS.length} (contrasena: ${PASSWORD_PRUEBAS})`);
  return ids;
}

// ---------------------------------------------------------------------------
// 3. Cursos, horarios y matriculas del estudiante de prueba
// ---------------------------------------------------------------------------

/** Las columnas TIME guardan la hora tal cual (hora local de Lima, sin zona). */
const hora = (hhmm: string): Date => new Date(`1970-01-01T${hhmm}:00Z`);

const LUNES = 1;
const MARTES = 2;
const MIERCOLES = 3;
const JUEVES = 4;
const VIERNES = 5;

interface DefinicionCurso {
  codigo: string;
  nombre: string;
  creditos: number;
  docente: RolUsuario;
  horarios: { dia: number; inicio: string; fin: string; aula: string }[];
}

const CURSOS: DefinicionCurso[] = [
  {
    codigo: 'SIS-701',
    nombre: 'Ingenieria de Software II',
    creditos: 4,
    docente: RolUsuario.DOCENTE,
    horarios: [
      { dia: LUNES, inicio: '08:00', fin: '10:00', aula: 'Pabellon C - Aula 201' },
      { dia: MIERCOLES, inicio: '08:00', fin: '10:00', aula: 'Laboratorio de Computo 2' },
    ],
  },
  {
    codigo: 'SIS-702',
    nombre: 'Base de Datos II',
    creditos: 4,
    docente: RolUsuario.DOCENTE,
    horarios: [
      { dia: MARTES, inicio: '10:00', fin: '12:00', aula: 'Pabellon C - Aula 203' },
      { dia: JUEVES, inicio: '10:00', fin: '12:00', aula: 'Laboratorio de Computo 1' },
    ],
  },
  {
    codigo: 'SIS-703',
    nombre: 'Inteligencia Artificial',
    creditos: 3,
    docente: RolUsuario.TUTOR,
    horarios: [
      { dia: LUNES, inicio: '14:00', fin: '16:00', aula: 'Pabellon C - Aula 105' },
      { dia: VIERNES, inicio: '08:00', fin: '10:00', aula: 'Laboratorio de Computo 3' },
    ],
  },
];

async function sembrarCursos(usuarios: Map<RolUsuario, number>): Promise<void> {
  const estudianteId = idDe(usuarios, RolUsuario.ESTUDIANTE);

  for (const { horarios, docente, ...curso } of CURSOS) {
    const datos = {
      nombre: curso.nombre,
      creditos: curso.creditos,
      ciclo: CICLO_ACTUAL,
      docenteId: idDe(usuarios, docente),
    };
    const registro = await prisma.curso.upsert({
      where: { codigo_periodo: { codigo: curso.codigo, periodo: PERIODO_ACTUAL } },
      create: { codigo: curso.codigo, periodo: PERIODO_ACTUAL, ...datos },
      update: datos,
    });

    for (const h of horarios) {
      const clave = { cursoId: registro.id, diaSemana: h.dia, horaInicio: hora(h.inicio) };
      await prisma.horario.upsert({
        where: { cursoId_diaSemana_horaInicio: clave },
        create: { ...clave, horaFin: hora(h.fin), aula: h.aula },
        update: { horaFin: hora(h.fin), aula: h.aula },
      });
    }

    const matricula = { usuarioId: estudianteId, cursoId: registro.id, periodo: PERIODO_ACTUAL };
    await prisma.matricula.upsert({
      where: { usuarioId_cursoId_periodo: matricula },
      create: matricula,
      update: { estado: 'ACTIVA' },
    });
  }
  console.log(`  cursos ${PERIODO_ACTUAL}: ${CURSOS.length}, estudiante matriculado en todos`);
}

// ---------------------------------------------------------------------------
// 4. Eventos de ejemplo
// ---------------------------------------------------------------------------

// Los nombres se guardan normalizados (minuscula, sin tildes), igual que los que
// crea la API (src/lib/texto.ts).
const ETIQUETAS = [
  { nombre: 'Inteligencia Artificial', color: '#7c3aed' },
  { nombre: 'Mineria', color: '#b45309' },
  { nombre: 'Desarrollo de Software', color: '#2563eb' },
  { nombre: 'Investigacion', color: '#059669' },
];

async function sembrarEventos(usuarios: Map<RolUsuario, number>): Promise<void> {
  const etiquetas = new Map<string, number>();
  for (const etiqueta of ETIQUETAS) {
    const nombre = normalizarEtiqueta(etiqueta.nombre);
    // Semillas anteriores guardaban el nombre sin normalizar: se renombra en el lugar.
    const anterior = await prisma.etiqueta.findUnique({ where: { nombre: etiqueta.nombre } });
    if (anterior && anterior.nombre !== nombre) {
      await prisma.etiqueta.update({ where: { id: anterior.id }, data: { nombre } });
    }
    const { id } = await prisma.etiqueta.upsert({
      where: { nombre },
      create: { nombre, color: etiqueta.color },
      update: { color: etiqueta.color },
    });
    etiquetas.set(nombre, id);
  }

  const promotorId = idDe(usuarios, RolUsuario.PROMOTOR);

  // Fechas dentro del semestre 2026-II a proposito: ambos eventos se cruzan con
  // los horarios sembrados arriba, para probar el calculo de clases afectadas.
  const eventos = [
    {
      titulo: 'Hackaton Andina de Innovacion Minera 2026',
      tipo: TipoEvento.HACKATON,
      descripcion:
        'Hackaton de 48 horas para proponer soluciones digitales a problemas de seguridad, trazabilidad y medio ambiente en la mineria de la sierra central.',
      organizador: 'Consorcio Tecnologico de la Sierra Central',
      modalidad: ModalidadEvento.PRESENCIAL,
      sede: 'Centro de Convenciones de Huancayo',
      ciudad: 'Huancayo',
      // Miercoles 9 a viernes 11 de diciembre de 2026 (08:00 a 18:00 hora de Lima)
      fechaInicio: new Date('2026-12-09T13:00:00Z'),
      fechaFin: new Date('2026-12-11T23:00:00Z'),
      inscripcionCierra: new Date('2026-12-04T04:59:59Z'),
      costo: 0,
      urlOficial: 'https://example.org/hackaton-andina-2026',
      otorgaCertificado: true,
      premio: 'S/ 10 000 para el primer puesto y pasantia en empresa auspiciadora',
      requiereViaje: true,
      estado: EstadoEvento.VERIFICADO,
      verificadoPorId: idDe(usuarios, RolUsuario.DIRECTOR),
      etiquetas: ['Mineria', 'Inteligencia Artificial', 'Desarrollo de Software'],
    },
    {
      titulo: 'Congreso Peruano de Estudiantes de Computacion e Informatica 2026',
      tipo: TipoEvento.CONGRESO,
      descripcion:
        'Encuentro nacional de estudiantes con ponencias, posters y talleres sobre ingenieria de software, ciencia de datos e investigacion aplicada.',
      organizador: 'Red Peruana de Escuelas de Computacion',
      modalidad: ModalidadEvento.HIBRIDO,
      sede: 'Auditorio central',
      ciudad: 'Arequipa',
      // Lunes 14 a miercoles 16 de diciembre de 2026
      fechaInicio: new Date('2026-12-14T13:00:00Z'),
      fechaFin: new Date('2026-12-16T22:00:00Z'),
      inscripcionCierra: new Date('2026-12-07T04:59:59Z'),
      costo: 150,
      urlOficial: 'https://example.org/congreso-computacion-2026',
      otorgaCertificado: true,
      premio: null,
      requiereViaje: true,
      estado: EstadoEvento.PENDIENTE,
      verificadoPorId: null,
      etiquetas: ['Investigacion', 'Desarrollo de Software'],
    },
  ];

  for (const { etiquetas: nombres, ...evento } of eventos) {
    const datos = { ...evento, pais: 'Peru', moneda: 'PEN', creadoPorId: promotorId };
    const existente = await prisma.evento.findFirst({
      where: { titulo: evento.titulo, fuenteId: null },
      select: { id: true },
    });
    const { id } = existente
      ? await prisma.evento.update({ where: { id: existente.id }, data: datos })
      : await prisma.evento.create({ data: datos });

    for (const nombre of nombres) {
      const etiquetaId = etiquetas.get(normalizarEtiqueta(nombre));
      if (etiquetaId === undefined) throw new Error(`Etiqueta no sembrada: ${nombre}`);
      await prisma.eventoEtiqueta.upsert({
        where: { eventoId_etiquetaId: { eventoId: id, etiquetaId } },
        create: { eventoId: id, etiquetaId },
        update: {},
      });
    }
  }
  console.log(
    `  eventos: ${eventos.length} (1 verificado, 1 pendiente), etiquetas: ${ETIQUETAS.length}`,
  );
}

// ---------------------------------------------------------------------------
// 5. Solicitudes de ejemplo (enviadas, esperando el primer paso)
// ---------------------------------------------------------------------------

async function sembrarSolicitudes(usuarios: Map<RolUsuario, number>): Promise<void> {
  const estudianteId = idDe(usuarios, RolUsuario.ESTUDIANTE);
  const hackaton = await prisma.evento.findFirstOrThrow({
    where: { tipo: TipoEvento.HACKATON, fuenteId: null },
    select: { id: true },
  });

  const solicitudes = [
    {
      // Cadena TUTOR -> DIRECTOR: firma primero la tutora responsable (tutor@), no tutor2@.
      codigo: 'HACKATON-2026-000001',
      tramite: 'HACKATON',
      eventoId: hackaton.id,
      docenteResponsableId: idDe(usuarios, RolUsuario.TUTOR),
      datos: {
        nombreEquipo: 'Los Andinos',
        retoElegido: 'Trazabilidad del mineral',
        requiereJustificacion: 'SI',
      },
    },
    {
      // Cadena DOCENTE: firma el docente responsable, que dicta clases al estudiante.
      codigo: 'JUSTIFICACION-2026-000001',
      tramite: 'JUSTIFICACION',
      eventoId: null,
      docenteResponsableId: idDe(usuarios, RolUsuario.DOCENTE),
      // Sin el adjunto `sustento`: los archivos llegan con el modulo de documentos.
      datos: {
        motivo: 'SALUD',
        fechaInicio: '2026-12-02',
        fechaFin: '2026-12-02',
        detalle: 'Cita medica programada',
      },
    },
  ];

  for (const { tramite, ...solicitud } of solicitudes) {
    const tipo = await prisma.tipoTramite.findUniqueOrThrow({ where: { codigo: tramite } });
    const datos = {
      ...solicitud,
      tipoTramiteId: tipo.id,
      solicitanteId: estudianteId,
      estado: 'ENVIADA' as const,
      pasoActual: 1,
      enviadaEn: new Date('2026-12-01T14:00:00Z'),
    };
    const { id } = await prisma.solicitud.upsert({
      where: { codigo: solicitud.codigo },
      create: datos,
      update: datos,
    });
    await prisma.participante.upsert({
      where: { solicitudId_usuarioId: { solicitudId: id, usuarioId: estudianteId } },
      create: { solicitudId: id, usuarioId: estudianteId, rol: 'RESPONSABLE', confirmado: true },
      update: { rol: 'RESPONSABLE', confirmado: true },
    });
  }
  console.log(`  solicitudes: ${solicitudes.length} enviadas, en el paso 1`);
}

// ---------------------------------------------------------------------------
// 6. Fuentes del agregador
// ---------------------------------------------------------------------------

async function sembrarFuentes(): Promise<void> {
  // Devpost publica hackatones en JSON y su robots.txt lo permite. Se marca confiable
  // (autoVerificar) para que la cartelera de desarrollo no nazca vacia; en produccion
  // lo decide un ADMIN.
  const devpost = {
    nombre: 'Devpost',
    tipo: TipoFuente.API,
    url: 'https://devpost.com/api/hackathons',
    config: { estados: ['upcoming', 'open'], maxPaginas: 15 },
    activa: true,
    autoVerificar: true,
  };
  await prisma.fuenteExterna.upsert({
    where: { codigo: 'devpost' },
    create: { codigo: 'devpost', ...devpost },
    update: devpost,
  });
  console.log('  fuentes del agregador: 1 (devpost)');
}

// ---------------------------------------------------------------------------

function idDe(usuarios: Map<RolUsuario, number>, rol: RolUsuario): number {
  const id = usuarios.get(rol);
  if (id === undefined) throw new Error(`Usuario de rol ${rol} no sembrado`);
  return id;
}

async function main(): Promise<void> {
  console.log('Sembrando base de datos...');
  await sembrarTramites();
  const usuarios = await sembrarUsuarios();
  await sembrarCursos(usuarios);
  await sembrarEventos(usuarios);
  await sembrarSolicitudes(usuarios);
  await sembrarFuentes();
  console.log('Semilla completa.');
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
