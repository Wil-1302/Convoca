/**
 * Semilla de desarrollo. Idempotente: se puede correr N veces y deja la base en
 * el mismo estado (upsert por codigo / email / claves unicas).
 *
 * Uso: make seed   (o: cd apps/api && npx prisma db seed)
 *
 * Necesita PostgreSQL y MinIO (los adjuntos de ejemplo de las solicitudes se suben ahi).
 * Los tests importan sembrarTramites() sin correr la semilla entera.
 */
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { Client as MinioClient } from 'minio';
import {
  EstadoEvento,
  ModalidadEvento,
  PrismaClient,
  RolUsuario,
  TipoEvento,
  TipoFuente,
} from '../src/generated/prisma/client.js';
import { hashPassword } from '../src/lib/password.js';
import { normalizarEtiqueta, type Campo } from '@convoca/compartido';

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

interface DefinicionTramite {
  codigo: string;
  nombre: string;
  descripcion: string;
  requiereEvento: boolean;
  /** Pide el rango salida-retorno (columnas de solicitudes, no datos). */
  pideFechas: boolean;
  esGrupal: boolean;
  permiteMonto: boolean;
  generaConstancia: boolean;
  /** Tipos de evento desde cuya ficha se puede pedir (vacio: no se pide desde un evento). */
  tiposEvento: TipoEvento[];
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

const TODOS_LOS_EVENTOS = Object.values(TipoEvento);

const TRAMITES: DefinicionTramite[] = [
  {
    codigo: 'HACKATON',
    nombre: 'Permiso para participar en hackaton o concurso',
    descripcion:
      'Autorizacion para que un equipo de estudiantes participe en una hackaton, con justificacion de las clases que se pierdan.',
    requiereEvento: true,
    pideFechas: true,
    esGrupal: true,
    permiteMonto: false,
    generaConstancia: true,
    tiposEvento: [TipoEvento.HACKATON, TipoEvento.CONCURSO],
    cadena: [
      { rol: TUTOR, diasLimite: 3 },
      { rol: DIRECTOR, diasLimite: 3 },
    ],
    campos: [
      texto('nombreEquipo', 'Nombre del equipo'),
      texto('retoElegido', 'Reto o categoria en la que compiten', false),
      texto('propuesta', 'Breve descripcion de la propuesta', false),
      seleccion('requiereJustificacion', 'Necesitan justificacion de inasistencias', SI_NO),
      archivo('constanciaInscripcion', 'Constancia de inscripcion en el evento'),
    ],
  },
  {
    codigo: 'CONGRESO',
    nombre: 'Permiso para asistir o exponer en congreso, taller o feria',
    descripcion:
      'Autorizacion para participar en un congreso academico como ponente, presentador de poster o asistente.',
    requiereEvento: true,
    pideFechas: true,
    esGrupal: false,
    permiteMonto: false,
    generaConstancia: true,
    tiposEvento: [TipoEvento.CONGRESO, TipoEvento.TALLER, TipoEvento.FERIA],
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
    pideFechas: true,
    esGrupal: true,
    permiteMonto: false,
    generaConstancia: true,
    tiposEvento: [],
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
    pideFechas: false,
    esGrupal: false,
    permiteMonto: false,
    generaConstancia: true,
    tiposEvento: [],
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
    pideFechas: false,
    esGrupal: false,
    permiteMonto: false,
    generaConstancia: true,
    tiposEvento: [],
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
    pideFechas: false,
    esGrupal: true,
    permiteMonto: true,
    generaConstancia: false,
    tiposEvento: TODOS_LOS_EVENTOS,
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
    pideFechas: true,
    esGrupal: false,
    permiteMonto: false,
    generaConstancia: false,
    tiposEvento: TODOS_LOS_EVENTOS,
    cadena: [{ rol: DOCENTE, diasLimite: 3 }],
    campos: [
      seleccion('motivo', 'Motivo', [
        ['EVENTO_ACADEMICO', 'Evento academico'],
        ['SALUD', 'Salud'],
        ['FAMILIAR', 'Familiar'],
        ['OTRO', 'Otro'],
      ]),
      texto('detalle', 'Detalle del motivo'),
      archivo('sustento', 'Documento de sustento'),
    ],
  },
];

export async function sembrarTramites(): Promise<void> {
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
// crea la API (normalizarEtiqueta de @convoca/compartido).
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

/** PDF minimo de una pagina, para los adjuntos de ejemplo. */
function pdfDeEjemplo(texto: string): Buffer {
  const contenido = `BT /F1 16 Tf 72 760 Td (${texto}) Tj ET`;
  return Buffer.from(
    [
      '%PDF-1.4',
      '1 0 obj <</Type /Catalog /Pages 2 0 R>> endobj',
      '2 0 obj <</Type /Pages /Kids [3 0 R] /Count 1>> endobj',
      '3 0 obj <</Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R ' +
        '/Resources <</Font <</F1 5 0 R>>>>>> endobj',
      `4 0 obj <</Length ${contenido.length}>> stream`,
      contenido,
      'endstream endobj',
      '5 0 obj <</Type /Font /Subtype /Type1 /BaseFont /Helvetica>> endobj',
      'trailer <</Root 1 0 R>>',
      '%%EOF',
      '',
    ].join('\n'),
  );
}

function clienteMinio(): { minio: MinioClient; bucket: string } {
  const { MINIO_ENDPOINT, MINIO_PORT, MINIO_USE_SSL, MINIO_ACCESS_KEY, MINIO_SECRET_KEY } =
    process.env;
  const bucket = process.env.MINIO_BUCKET;
  if (!MINIO_ENDPOINT || !MINIO_PORT || !MINIO_ACCESS_KEY || !MINIO_SECRET_KEY || !bucket) {
    throw new Error('Faltan las variables MINIO_* (la semilla sube adjuntos de ejemplo)');
  }
  return {
    bucket,
    minio: new MinioClient({
      endPoint: MINIO_ENDPOINT,
      port: Number(MINIO_PORT),
      useSSL: MINIO_USE_SSL === 'true',
      accessKey: MINIO_ACCESS_KEY,
      secretKey: MINIO_SECRET_KEY,
    }),
  };
}

/**
 * Sube un PDF de ejemplo y lo registra como documento ADJUNTO de la solicitud
 * (idempotente: misma clave de objeto, misma fila). Devuelve el id del documento, que
 * es lo que guarda el campo `archivo` en solicitudes.datos.
 */
async function adjuntarEjemplo(
  almacen: { minio: MinioClient; bucket: string },
  solicitud: { id: number; codigo: string },
  clave: string,
): Promise<number> {
  const archivo = pdfDeEjemplo(`Documento de ejemplo: ${solicitud.codigo} / ${clave}`);
  const archivoUrl = `semilla/${solicitud.codigo}/${clave}.pdf`;
  await almacen.minio.putObject(almacen.bucket, archivoUrl, archivo, archivo.length, {
    'Content-Type': 'application/pdf',
  });
  const hash = createHash('sha256').update(archivo).digest('hex');
  const existente = await prisma.documento.findFirst({
    where: { solicitudId: solicitud.id, archivoUrl },
    select: { id: true },
  });
  const metadatos = {
    hash,
    nombreArchivo: `${clave}.pdf`,
    tipoMime: 'application/pdf',
    tamanoBytes: archivo.length,
  };
  if (existente) {
    await prisma.documento.update({ where: { id: existente.id }, data: metadatos });
    return existente.id;
  }
  const { id } = await prisma.documento.create({
    data: { solicitudId: solicitud.id, tipo: 'ADJUNTO', archivoUrl, ...metadatos },
    select: { id: true },
  });
  return id;
}

/**
 * Solicitudes ENVIADAS, en el primer paso. Cada una debe ser alcanzable por la maquina
 * de estados (test/integracion/semilla.test.ts lo comprueba): datos completos segun el
 * formulario de su tipo, con sus adjuntos obligatorios, y docente responsable con rol.
 */
async function sembrarSolicitudes(usuarios: Map<RolUsuario, number>): Promise<void> {
  const almacen = clienteMinio();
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
      fechaSalida: new Date('2026-12-08T00:00:00Z'),
      fechaRetorno: new Date('2026-12-12T00:00:00Z'),
      datos: {
        nombreEquipo: 'Los Andinos',
        retoElegido: 'Trazabilidad del mineral',
        requiereJustificacion: 'SI',
      },
      adjuntos: ['constanciaInscripcion'],
    },
    {
      // Cadena DOCENTE: firma el docente responsable, que dicta clases al estudiante.
      codigo: 'JUSTIFICACION-2026-000001',
      tramite: 'JUSTIFICACION',
      eventoId: null,
      docenteResponsableId: idDe(usuarios, RolUsuario.DOCENTE),
      fechaSalida: new Date('2026-12-02T00:00:00Z'),
      fechaRetorno: new Date('2026-12-02T00:00:00Z'),
      datos: {
        motivo: 'SALUD',
        detalle: 'Cita medica programada',
      },
      adjuntos: ['sustento'],
    },
  ];

  for (const { tramite, adjuntos, ...solicitud } of solicitudes) {
    const tipo = await prisma.tipoTramite.findUniqueOrThrow({ where: { codigo: tramite } });
    const fila = {
      ...solicitud,
      tipoTramiteId: tipo.id,
      solicitanteId: estudianteId,
      estado: 'ENVIADA' as const,
      pasoActual: 1,
      enviadaEn: new Date('2026-12-01T14:00:00Z'),
      pasoIniciadoEn: new Date('2026-12-01T14:00:00Z'),
    };
    const { id } = await prisma.solicitud.upsert({
      where: { codigo: solicitud.codigo },
      create: fila,
      update: fila,
    });
    await prisma.participante.upsert({
      where: { solicitudId_usuarioId: { solicitudId: id, usuarioId: estudianteId } },
      create: { solicitudId: id, usuarioId: estudianteId, rol: 'LIDER', confirmado: true },
      update: { rol: 'LIDER', confirmado: true },
    });

    // El adjunto necesita la solicitud creada; despues su id entra en los datos.
    const archivos: Record<string, number> = {};
    for (const clave of adjuntos) {
      archivos[clave] = await adjuntarEjemplo(almacen, { id, codigo: solicitud.codigo }, clave);
    }
    await prisma.solicitud.update({
      where: { id },
      data: { datos: { ...solicitud.datos, ...archivos } },
    });

    // El codigo se escribio a mano: el contador de la API debe saber que ya se uso,
    // o la primera solicitud real de ese tipo y anio chocaria con esta.
    const [, anio, numero] = solicitud.codigo.split('-').slice(-3);
    await prisma.$executeRaw`
      INSERT INTO correlativos_solicitud (tipo_tramite_id, anio, ultimo)
      VALUES (${tipo.id}, ${Number(anio)}, ${Number(numero)})
      ON CONFLICT (tipo_tramite_id, anio)
      DO UPDATE SET ultimo = GREATEST(correlativos_solicitud.ultimo, EXCLUDED.ultimo)`;
  }
  console.log(
    `  solicitudes: ${solicitudes.length} enviadas, en el paso 1, con adjuntos de ejemplo`,
  );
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

/**
 * Un evento como los que trae el agregador desde Devpost (ficticio: example.org), para que
 * la cartelera de desarrollo muestre las dos marcas de origen. Nace VERIFICADO porque la
 * fuente es confiable (autoVerificar).
 */
async function sembrarEventoImportado(): Promise<void> {
  const fuente = await prisma.fuenteExterna.findUniqueOrThrow({
    where: { codigo: 'devpost' },
    select: { id: true },
  });
  const ref = 'semilla-hackaton-clima-2027';
  const datos = {
    titulo: 'Global Climate Data Hackathon 2027',
    tipo: TipoEvento.HACKATON,
    descripcion:
      'Hackaton en linea para construir herramientas abiertas con datos climaticos publicos. Equipos de hasta 4 personas.',
    organizador: 'Open Climate Collective',
    modalidad: ModalidadEvento.VIRTUAL,
    sede: null,
    ciudad: null,
    pais: 'Internacional',
    // Viernes 15 a domingo 17 de enero de 2027
    fechaInicio: new Date('2027-01-15T14:00:00Z'),
    fechaFin: new Date('2027-01-17T23:00:00Z'),
    inscripcionCierra: new Date('2027-01-10T04:59:59Z'),
    costo: 0,
    moneda: 'USD',
    urlOficial: 'https://example.org/climate-data-hackathon-2027',
    otorgaCertificado: false,
    premio: 'USD 5 000 en premios',
    requiereViaje: false,
    estado: EstadoEvento.VERIFICADO,
    fuenteId: fuente.id,
    fuenteExternaRef: ref,
  };
  const existente = await prisma.evento.findFirst({
    where: { fuenteId: fuente.id, fuenteExternaRef: ref },
    select: { id: true },
  });
  if (existente) await prisma.evento.update({ where: { id: existente.id }, data: datos });
  else await prisma.evento.create({ data: datos });
  console.log('  eventos importados: 1 (devpost, ficticio)');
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
  await sembrarEventoImportado();
  console.log('Semilla completa.');
}

export async function desconectarSemilla(): Promise<void> {
  await prisma.$disconnect();
}

// Solo corre si se ejecuta directamente (prisma db seed / tsx), no al importarlo.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
    .catch((error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => {
      void prisma.$disconnect();
    });
}
