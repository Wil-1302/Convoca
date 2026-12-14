/**
 * Catalogo con el que nace cualquier base, de desarrollo o de produccion: los tipos de
 * tramite con su formulario y su cadena de aprobacion, y las fuentes del agregador. Sin
 * usuarios ni datos de prueba. Lo usan la semilla de desarrollo (seed.ts) y la carga
 * inicial de produccion (inicial.ts). Idempotente: upsert por codigo.
 */
import {
  type PrismaClient,
  RolUsuario,
  TipoEvento,
  TipoFuente,
} from '../src/generated/prisma/client.js';
import type { Campo } from '@convoca/compartido';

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
  ['SI', 'Sí'],
  ['NO', 'No'],
];

const { TUTOR, DIRECTOR, DECANO, DOCENTE } = RolUsuario;

const TODOS_LOS_EVENTOS = Object.values(TipoEvento);

export const TRAMITES: DefinicionTramite[] = [
  {
    codigo: 'HACKATON',
    nombre: 'Permiso para participar en hackatón o concurso',
    descripcion:
      'Autorización para que un equipo de estudiantes participe en una hackatón o un concurso, con justificación de las clases que se pierdan.',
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
      texto('retoElegido', 'Reto o categoría en la que compiten', false),
      texto('propuesta', 'Breve descripción de la propuesta', false),
      seleccion('requiereJustificacion', 'Necesitan justificación de inasistencias', SI_NO),
      archivo('constanciaInscripcion', 'Constancia de inscripción en el evento'),
    ],
  },
  {
    codigo: 'CONGRESO',
    nombre: 'Congreso, taller o feria',
    descripcion:
      'Autorización para participar en un congreso, taller o feria académica como ponente, presentador de póster o asistente.',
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
      seleccion('tipoParticipacion', 'Tipo de participación', [
        ['PONENTE', 'Ponente'],
        ['POSTER', 'Presentación de póster'],
        ['ASISTENTE', 'Asistente'],
      ]),
      texto('tituloPonencia', 'Título de la ponencia o póster', false),
      texto('lineaInvestigacion', 'Línea de investigación', false),
      archivo('cartaAceptacion', 'Carta de aceptación del comité organizador', false),
      archivo('resumen', 'Resumen (abstract) de la ponencia', false),
    ],
  },
  {
    codigo: 'VISITA_TECNICA',
    nombre: 'Visita técnica a empresa',
    descripcion:
      'Un docente con su grupo de estudiantes visita una empresa o institución vinculada a un curso.',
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
      texto('empresa', 'Empresa o institución a visitar'),
      texto('direccionEmpresa', 'Dirección de la empresa'),
      texto('contactoEmpresa', 'Persona de contacto en la empresa'),
      texto('cursoVinculado', 'Curso al que se vincula la visita'),
      texto('objetivo', 'Objetivo académico de la visita'),
      seleccion('transporte', 'Transporte', [
        ['BUS_UNIVERSIDAD', 'Bus de la universidad'],
        ['TRANSPORTE_CONTRATADO', 'Transporte contratado'],
        ['TRANSPORTE_PUBLICO', 'Transporte público'],
        ['PROPIO', 'Movilidad propia'],
      ]),
      archivo('cartaEmpresa', 'Carta de aceptación de la empresa', false),
    ],
  },
  {
    codigo: 'MOVILIDAD',
    nombre: 'Movilidad estudiantil',
    descripcion:
      'Postulación para cursar un periodo académico en otra universidad nacional o extranjera con convalidación de cursos.',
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
      texto('paisDestino', 'País de destino'),
      seleccion('ambito', 'Ámbito', [
        ['NACIONAL', 'Nacional'],
        ['INTERNACIONAL', 'Internacional'],
      ]),
      seleccion('semestre', 'Periodo de movilidad', [
        ['27A', '27A (marzo a julio)'],
        ['27B', '27B (agosto a diciembre)'],
      ]),
      texto('programa', 'Programa o convenio de movilidad', false),
      texto('cursosConvalidar', 'Cursos que se proponen convalidar'),
      archivo('cartaAceptacion', 'Carta de aceptación de la universidad de destino'),
      archivo('recordAcademico', 'Récord académico'),
    ],
  },
  {
    codigo: 'PRACTICAS',
    nombre: 'Prácticas preprofesionales',
    descripcion:
      'Registro y autorización de prácticas preprofesionales en una empresa o institución.',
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
      texto('empresa', 'Empresa o institución'),
      texto('ruc', 'RUC de la empresa'),
      texto('area', 'Área donde harás las prácticas'),
      texto('supervisor', 'Nombre del supervisor en la empresa'),
      texto('correoSupervisor', 'Correo del supervisor'),
      fecha('fechaInicio', 'Fecha de inicio'),
      fecha('fechaFin', 'Fecha de fin'),
      numero('horasSemanales', 'Horas semanales'),
      archivo('cartaAceptacion', 'Carta de aceptación de la empresa'),
      archivo('planPracticas', 'Plan de prácticas', false),
    ],
  },
  {
    codigo: 'APOYO_ECONOMICO',
    nombre: 'Apoyo económico para participar',
    descripcion:
      'Financiamiento (pasajes, inscripción, hospedaje o viáticos) para participar en un evento, una visita técnica o una movilidad.',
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
        ['INSCRIPCION', 'Inscripción'],
        ['HOSPEDAJE', 'Hospedaje'],
        ['VIATICOS', 'Viáticos'],
        ['OTRO', 'Otro'],
      ]),
      texto('justificacion', 'Por qué necesitas el apoyo'),
      texto('otrasFuentes', 'Otras fuentes de financiamiento', false),
      archivo('cotizacion', 'Cotización o proforma'),
    ],
  },
  {
    codigo: 'JUSTIFICACION',
    nombre: 'Justificación de inasistencia',
    descripcion: 'Justificación de inasistencia a clases ante el docente del curso.',
    requiereEvento: false,
    pideFechas: true,
    esGrupal: false,
    permiteMonto: false,
    generaConstancia: false,
    tiposEvento: TODOS_LOS_EVENTOS,
    cadena: [{ rol: DOCENTE, diasLimite: 3 }],
    campos: [
      seleccion('motivo', 'Motivo', [
        ['EVENTO_ACADEMICO', 'Evento académico'],
        ['SALUD', 'Salud'],
        ['FAMILIAR', 'Familiar'],
        ['OTRO', 'Otro'],
      ]),
      texto('detalle', 'Detalle del motivo'),
      archivo('sustento', 'Documento de sustento'),
    ],
  },
];

export async function cargarTramites(prisma: PrismaClient): Promise<void> {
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

/**
 * Fuentes del agregador. Devpost publica hackatones en JSON y su robots.txt lo permite.
 * autoVerificar decide si sus eventos nacen VERIFICADO: en desarrollo si, para que la
 * cartelera no nazca vacia; en produccion no, hasta que un ADMIN la marque confiable.
 * Al recargar el catalogo no se pisa lo que un ADMIN haya cambiado en una fuente existente.
 */
export async function cargarFuentes(
  prisma: PrismaClient,
  { autoVerificar, actualizar }: { autoVerificar: boolean; actualizar: boolean },
): Promise<void> {
  const devpost = {
    nombre: 'Devpost',
    tipo: TipoFuente.API,
    url: 'https://devpost.com/api/hackathons',
    config: { estados: ['upcoming', 'open'], maxPaginas: 15 },
    activa: true,
    autoVerificar,
  };
  await prisma.fuenteExterna.upsert({
    where: { codigo: 'devpost' },
    create: { codigo: 'devpost', ...devpost },
    update: actualizar ? devpost : {},
  });
  console.log(`  fuentes del agregador: 1 (devpost${autoVerificar ? ', confiable' : ''})`);
}
