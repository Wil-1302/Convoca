/**
 * Semilla DEMO: un semestre realista para que los tableros del Inicio se vean vivos. Va
 * aparte de la semilla base y corre despues de ella (make seed-demo hace las dos):
 *
 *   - 120 estudiantes repartidos en promociones 2019-2026 (codigo AAAA20NNNN, ciclo segun
 *     el anio de ingreso), dos tutores y un docente mas
 *   - 15 eventos verificados, pasados y futuros, con fechas relativas a HOY
 *   - 40 solicitudes en todos los estados, con sus firmas y adjuntos
 *   - los periodos academicos del anio pasado y este, y el presupuesto del periodo vigente
 *
 * Cada solicitud se lleva a su estado con la maquina de estados real (transicion): la que
 * no pase la validacion del envio o pida una transicion invalida hace fallar la semilla.
 * Las firmas se encadenan con calcularHashFirma, como en la API.
 *
 * Idempotente: usuarios y eventos por email / titulo; una solicitud que ya existe (por su
 * codigo) no se toca, porque sus aprobaciones son solo de insercion. Las fechas de las
 * solicitudes quedan las de la primera corrida: para refrescarlas, recrea la base.
 *
 * Solo para tests y demos. Se niega a correr en produccion (crea usuarios con contrasena
 * conocida) y en una base con el padron real cargado (correos @undac.edu.pe), para que nunca se
 * mezclen alumnos inventados con reales. Tambien siembra al estudiante de prueba
 * estudiante@convoca.test, que la semilla base ya no crea.
 */
import { pathToFileURL } from 'node:url';
import {
  DOMINIO_INSTITUCIONAL,
  esquemaCamposSchema,
  nombrePeriodo,
  type Campo,
  type RolUsuario as Rol,
} from '@convoca/compartido';
import {
  EstadoEvento,
  EstadoPadron,
  ModalidadEvento,
  RolUsuario,
  TipoEvento,
} from '../src/generated/prisma/client.js';
import { calcularHashFirma } from '../src/dominio/solicitudes/firma.js';
import {
  transicion,
  type PasoCadena,
  type Situacion,
} from '../src/dominio/solicitudes/maquina-estados.js';
import { fechaLima, instanteLima } from '../src/dominio/tiempo-lima.js';
import { hashPassword } from '../src/lib/password.js';
import {
  INICIO_VIGENCIA,
  PASSWORD_A_LA_VISTA,
  PASSWORD_PRUEBAS,
  adjuntarEjemplo,
  clienteMinio,
  prismaSemilla as prisma,
  sembrarEstudianteDePrueba,
  sinTildes,
} from './seed.js';

/**
 * El padron inventado solo se siembra en la demo (CONVOCA_DEMO=true): ahi no se puede importar
 * uno, asi que la pantalla del padron necesita filas. En desarrollo y en el e2e queda vacio para
 * probar la importacion desde cero.
 */
const CON_PADRON = process.env.CONVOCA_DEMO === 'true';

if (process.env.NODE_ENV === 'production' && process.env.CONVOCA_DEMO !== 'true') {
  console.error(
    'La semilla demo crea usuarios con contrasena conocida: en produccion solo corre con ' +
      'CONVOCA_DEMO=true.',
  );
  process.exit(1);
}

const DIA_MS = 24 * 60 * 60 * 1000;
const HORA_MS = 60 * 60 * 1000;
const AHORA = new Date();
const DOMINIO = 'demo.convoca.test';

// ---------------------------------------------------------------------------
// Azar reproducible (mulberry32): la misma semilla da el mismo semestre.
// ---------------------------------------------------------------------------

function generador(semilla: number): () => number {
  let estado = semilla;
  return () => {
    estado = (estado + 0x6d2b79f5) | 0;
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const azar = generador(2026);
const entre = (min: number, max: number): number => min + azar() * (max - min);
const entero = (min: number, max: number): number => Math.floor(entre(min, max + 1));
function uno<T>(lista: readonly T[]): T {
  const elegido = lista[Math.floor(azar() * lista.length)];
  if (elegido === undefined) throw new Error('Lista vacia');
  return elegido;
}

/** Dia de Lima a `dias` de hoy, a la hora indicada. */
const enDias = (dias: number, hora = '09:00'): Date =>
  instanteLima(fechaLima(new Date(AHORA.getTime() + dias * DIA_MS)), hora);

// ---------------------------------------------------------------------------
// 1. Personas
// ---------------------------------------------------------------------------

const NOMBRES = [
  'Ana Lucía',
  'Bruno',
  'Carla',
  'Diego Armando',
  'Elena',
  'Fernando',
  'Gabriela',
  'Héctor',
  'Isabel',
  'Jhon',
  'Karen',
  'Luis Miguel',
  'Milagros',
  'Nilton',
  'Olga',
  'Percy',
  'Rocío',
  'Sergio',
  'Tania',
  'Ulises',
  'Valeria',
  'Wilmer',
  'Yesenia',
  'Zaida',
  'Alexis',
  'Brenda',
  'César',
  'Daniela',
  'Edwin',
  'Flor',
  'Gustavo',
  'Heidy',
  'Iván',
  'Jazmín',
  'Kevin',
  'Lizbeth',
];
const APELLIDOS = [
  'Quispe',
  'Huamán',
  'Rojas',
  'Ticse',
  'Espinoza',
  'Cárdenas',
  'Meza',
  'Palacios',
  'Galarza',
  'Huaringa',
  'Laureano',
  'Atencio',
  'Cristóbal',
  'Ricse',
  'Chamorro',
  'Inga',
  'Vílchez',
  'Bernardo',
  'Soto',
  'Ponce',
  'Yupanqui',
  'Mamani',
  'Condor',
  'Santiago',
  'Basilio',
  'Ramos',
];

/** Promociones y cuantos estudiantes tiene cada una (120 en total). */
const PROMOCIONES: [number, number][] = [
  [2019, 4],
  [2020, 8],
  [2021, 16],
  [2022, 22],
  [2023, 24],
  [2024, 22],
  [2025, 14],
  [2026, 10],
];

/** Ciclo segun el anio de ingreso: dos por anio, hasta el decimo. */
function cicloDe(promocion: number): number {
  const anio = AHORA.getUTCFullYear();
  const segundo = Number(fechaLima(AHORA).slice(5, 7)) >= 8;
  return Math.min(10, Math.max(1, (anio - promocion) * 2 + (segundo ? 2 : 1)));
}

interface Persona {
  email: string;
  nombres: string;
  apellidos: string;
  rol: RolUsuario;
  codigoAlumno?: string;
  ciclo?: number;
}

function personasDemo(): Persona[] {
  const personas: Persona[] = [
    {
      email: `tutora.laureano@${DOMINIO}`,
      nombres: 'Gladys',
      apellidos: 'Laureano Atencio',
      rol: RolUsuario.TUTOR,
    },
    {
      email: `tutor.cristobal@${DOMINIO}`,
      nombres: 'Edgar',
      apellidos: 'Cristóbal Ricse',
      rol: RolUsuario.TUTOR,
    },
    {
      email: `docente.inga@${DOMINIO}`,
      nombres: 'Marco Antonio',
      apellidos: 'Inga Vílchez',
      rol: RolUsuario.DOCENTE,
    },
  ];
  for (const [promocion, cantidad] of PROMOCIONES) {
    for (let i = 1; i <= cantidad; i += 1) {
      const codigo = `${promocion}20${String(i).padStart(4, '0')}`;
      personas.push({
        email: `a${codigo}@${DOMINIO}`,
        nombres: uno(NOMBRES),
        apellidos: `${uno(APELLIDOS)} ${uno(APELLIDOS)}`,
        rol: RolUsuario.ESTUDIANTE,
        codigoAlumno: codigo,
        ciclo: cicloDe(promocion),
      });
    }
  }
  return personas;
}

async function sembrarPersonas(): Promise<Map<string, number>> {
  const ids = new Map<string, number>();
  const passwordHash = await hashPassword(PASSWORD_PRUEBAS);
  for (const { rol, email, ...persona } of personasDemo()) {
    const datos = {
      nombres: persona.nombres,
      apellidos: persona.apellidos,
      codigoAlumno: persona.codigoAlumno ?? null,
      ciclo: persona.ciclo ?? null,
      activo: true,
    };
    const { id } = await prisma.usuario.upsert({
      where: { email },
      // La contrasena tambien al actualizar: la demo de produccion la cambia por la suya.
      create: { email, passwordHash, ...datos },
      update: { passwordHash, ...datos },
      select: { id: true },
    });
    await prisma.rolAsignado.upsert({
      where: { usuarioId_rol_vigenteDesde: { usuarioId: id, rol, vigenteDesde: INICIO_VIGENCIA } },
      create: { usuarioId: id, rol, vigenteDesde: INICIO_VIGENCIA },
      update: { vigenteHasta: null },
    });
    if (CON_PADRON && rol === RolUsuario.ESTUDIANTE && persona.codigoAlumno) {
      await alPadron(email, persona.nombres, persona.apellidos, persona.codigoAlumno, id);
    }
    ids.set(email, id);
  }
  // Ingresantes que todavia no crean su cuenta: el padron de la demo tambien tiene pendientes.
  const anio = Number(fechaLima(AHORA).slice(0, 4));
  for (let i = 1; CON_PADRON && i <= 8; i += 1) {
    const codigo = `${anio}20${String(900 + i).padStart(4, '0')}`;
    await alPadron(
      `a${codigo}@${DOMINIO}`,
      uno(NOMBRES),
      `${uno(APELLIDOS)} ${uno(APELLIDOS)}`,
      codigo,
      null,
    );
  }
  console.log(
    `  personas demo: ${ids.size}${CON_PADRON ? ', con su padron' : ''} (contrasena: ${PASSWORD_A_LA_VISTA})`,
  );
  return ids;
}

/**
 * Una fila del padron inventado: con su cuenta (REGISTRADO) o sin ella (PENDIENTE). Correos
 * de la demo, nunca institucionales: el padron real no se mezcla con este.
 */
async function alPadron(
  correo: string,
  nombres: string,
  apellidos: string,
  codigo: string,
  usuarioId: number | null,
): Promise<void> {
  const [apellidoPaterno = apellidos, apellidoMaterno = null] = apellidos.split(' ');
  const datos = {
    nombres,
    apellidoPaterno,
    apellidoMaterno,
    anioIngreso: Number(codigo.slice(0, 4)),
    estado: usuarioId === null ? EstadoPadron.PENDIENTE : EstadoPadron.REGISTRADO,
    usuarioId,
  };
  await prisma.padronEstudiante.upsert({
    where: { correo },
    create: { correo, ...datos },
    update: datos,
  });
}

/** Id de una cuenta de la semilla base. */
async function base(email: string): Promise<number> {
  const fila = await prisma.usuario.findUnique({ where: { email }, select: { id: true } });
  if (!fila) throw new Error(`Falta ${email}: corre primero la semilla base (make seed)`);
  return fila.id;
}

// ---------------------------------------------------------------------------
// 2. Eventos (fechas relativas a hoy)
// ---------------------------------------------------------------------------

interface DefinicionEvento {
  titulo: string;
  tipo: TipoEvento;
  modalidad: ModalidadEvento;
  ciudad: string | null;
  organizador: string;
  /** Dias desde hoy hasta el inicio; negativo, ya paso. */
  inicio: number;
  duracion: number;
  /** Dias desde hoy hasta el cierre de inscripcion (si no, 7 dias antes del inicio). */
  cierre?: number;
}

const EVENTOS: DefinicionEvento[] = [
  {
    titulo: 'Hackathon Minería Segura 2026',
    tipo: TipoEvento.HACKATON,
    modalidad: ModalidadEvento.PRESENCIAL,
    ciudad: 'Cerro de Pasco',
    organizador: 'Cámara Minera del Centro',
    inicio: -220,
    duracion: 2,
  },
  {
    titulo: 'UNDAC Code Sprint',
    tipo: TipoEvento.HACKATON,
    modalidad: ModalidadEvento.PRESENCIAL,
    ciudad: 'Cerro de Pasco',
    organizador: 'EFPISC UNDAC',
    inicio: -110,
    duracion: 1,
  },
  {
    titulo: 'Congreso Regional de Ingeniería de Sistemas y Computación',
    tipo: TipoEvento.CONGRESO,
    modalidad: ModalidadEvento.PRESENCIAL,
    ciudad: 'Huancayo',
    organizador: 'Colegio de Ingenieros - CD Junín',
    inicio: -95,
    duracion: 3,
  },
  {
    titulo: 'Concurso Regional de Programación Competitiva',
    tipo: TipoEvento.CONCURSO,
    modalidad: ModalidadEvento.PRESENCIAL,
    ciudad: 'Lima',
    organizador: 'Red de Programación Competitiva del Perú',
    inicio: -80,
    duracion: 1,
  },
  {
    titulo: 'Taller de Ciberseguridad Ofensiva',
    tipo: TipoEvento.TALLER,
    modalidad: ModalidadEvento.VIRTUAL,
    ciudad: null,
    organizador: 'Comunidad Hack Andino',
    inicio: -70,
    duracion: 2,
  },
  {
    titulo: 'Feria de Innovación Tecnológica del Centro',
    tipo: TipoEvento.FERIA,
    modalidad: ModalidadEvento.PRESENCIAL,
    ciudad: 'Huánuco',
    organizador: 'Gobierno Regional de Huánuco',
    inicio: -60,
    duracion: 2,
  },
  {
    titulo: 'Hackathon AgroTech Andino',
    tipo: TipoEvento.HACKATON,
    modalidad: ModalidadEvento.HIBRIDO,
    ciudad: 'Tarma',
    organizador: 'Cooperativa Agraria de Tarma',
    inicio: -45,
    duracion: 2,
  },
  {
    titulo: 'Congreso Internacional de Ciencia de Datos',
    tipo: TipoEvento.CONGRESO,
    modalidad: ModalidadEvento.HIBRIDO,
    ciudad: 'Lima',
    organizador: 'Sociedad Peruana de Estadística e Informática',
    inicio: -30,
    duracion: 3,
  },
  {
    titulo: 'Datatón Datos Abiertos Perú',
    tipo: TipoEvento.HACKATON,
    modalidad: ModalidadEvento.VIRTUAL,
    ciudad: null,
    organizador: 'Comunidad de Datos Abiertos',
    inicio: -20,
    duracion: 2,
  },
  {
    titulo: 'Taller Cloud Native para estudiantes',
    tipo: TipoEvento.TALLER,
    modalidad: ModalidadEvento.VIRTUAL,
    ciudad: null,
    organizador: 'Comunidad Cloud Perú',
    inicio: -8,
    duracion: 1,
  },
  {
    titulo: 'Hackathon Ciudades Inteligentes Junín',
    tipo: TipoEvento.HACKATON,
    modalidad: ModalidadEvento.PRESENCIAL,
    ciudad: 'Huancayo',
    organizador: 'Municipalidad Provincial de Huancayo',
    inicio: 12,
    duracion: 2,
    cierre: 4,
  },
  {
    titulo: 'Congreso Nacional de Estudiantes de Software',
    tipo: TipoEvento.CONGRESO,
    modalidad: ModalidadEvento.PRESENCIAL,
    ciudad: 'Lima',
    organizador: 'Asociación Peruana de Software',
    inicio: 25,
    duracion: 3,
    cierre: 9,
  },
  {
    titulo: 'Concurso Nacional de Robótica Educativa',
    tipo: TipoEvento.CONCURSO,
    modalidad: ModalidadEvento.PRESENCIAL,
    ciudad: 'Arequipa',
    organizador: 'Red Peruana de Robótica',
    inicio: 40,
    duracion: 2,
    cierre: 2,
  },
  {
    titulo: 'Feria Laboral TI Sierra Central',
    tipo: TipoEvento.FERIA,
    modalidad: ModalidadEvento.PRESENCIAL,
    ciudad: 'Cerro de Pasco',
    organizador: 'Oficina de Empleabilidad UNDAC',
    inicio: 55,
    duracion: 1,
    cierre: 20,
  },
  {
    titulo: 'Taller de IA Generativa Aplicada',
    tipo: TipoEvento.TALLER,
    modalidad: ModalidadEvento.VIRTUAL,
    ciudad: null,
    organizador: 'Laboratorio de IA UNDAC',
    inicio: 70,
    duracion: 2,
    cierre: 30,
  },
];

interface EventoSembrado {
  id: number;
  tipo: TipoEvento;
  inicio: Date;
  fin: Date;
}

/** Lo que dice «De qué se trata» en cada evento inventado, segun su tipo. */
const DE_QUE_SE_TRATA: Record<TipoEvento, string> = {
  HACKATON:
    'Equipos de estudiantes construyen en pocos días una solución a un reto planteado por los organizadores. Hay mentorías y un jurado elige a los ganadores.',
  CONGRESO:
    'Ponencias, pósteres y talleres para estudiantes, docentes e investigadores. Se puede asistir o presentar un trabajo.',
  CONCURSO:
    'Competencia por equipos con jurado y premios para los primeros puestos. Las bases detallan las categorías y los requisitos.',
  BECA: 'Convocatoria de beca para estudiantes de pregrado. Las bases detallan los requisitos y los documentos.',
  TALLER:
    'Taller práctico con cupos limitados. Lleva tu laptop: se trabaja sobre ejercicios desde el primer día.',
  FERIA:
    'Feria abierta con stands de empresas, proyectos de estudiantes y charlas cortas. Ideal para hacer contactos.',
  OTRO: 'Evento abierto a estudiantes de la escuela. Revisa la página oficial para los detalles.',
};

async function sembrarEventos(): Promise<EventoSembrado[]> {
  const promotorId = await base('promotor@convoca.test');
  const directorId = await base('director@convoca.test');
  const sembrados: EventoSembrado[] = [];
  for (const def of EVENTOS) {
    const inicio = enDias(def.inicio, '09:00');
    const fin = enDias(def.inicio + def.duracion - 1, '18:00');
    const datos = {
      titulo: def.titulo,
      tipo: def.tipo,
      descripcion: DE_QUE_SE_TRATA[def.tipo],
      organizador: def.organizador,
      modalidad: def.modalidad,
      sede: def.ciudad ? `Sede central, ${def.ciudad}` : null,
      ciudad: def.ciudad,
      pais: 'Perú',
      fechaInicio: inicio,
      fechaFin: fin,
      inscripcionCierra: enDias(def.cierre ?? def.inicio - 7, '23:59'),
      costo: 0,
      moneda: 'PEN',
      urlOficial: 'https://example.org/convoca-demo',
      otorgaCertificado: true,
      requiereViaje: def.ciudad !== null && def.ciudad !== 'Cerro de Pasco',
      estado: EstadoEvento.VERIFICADO,
      verificadoPorId: directorId,
      creadoPorId: promotorId,
    };
    // Por su titulo, o por el mismo sin tildes: el de bases sembradas antes, que se corrige.
    const existente = await prisma.evento.findFirst({
      where: { titulo: { in: [def.titulo, sinTildes(def.titulo)] }, fuenteId: null },
      select: { id: true },
    });
    const { id } = existente
      ? await prisma.evento.update({
          where: { id: existente.id },
          data: datos,
          select: { id: true },
        })
      : await prisma.evento.create({ data: datos, select: { id: true } });
    sembrados.push({ id, tipo: def.tipo, inicio, fin });
  }
  console.log(`  eventos demo: ${sembrados.length} verificados (pasados y futuros)`);
  return sembrados;
}

// ---------------------------------------------------------------------------
// 3. Solicitudes
// ---------------------------------------------------------------------------

/**
 * Guion de decisiones: A aprobar, O observar (el estudiante reenvia antes de la siguiente
 * letra), R rechazar, I iniciar (llego la fecha), C cerrar (con reporte). '' es enviada
 * sin firmas; null, un borrador que nunca se envio.
 */
type Guion = string | null;

interface Plan {
  tramite: string;
  guion: Guion;
  /** Indice en EVENTOS, si el tramite va ligado a un evento. */
  evento: number | null;
  /** Integrantes ademas del solicitante (si el tramite es grupal). */
  integrantes: number;
  /** Solicitante: 'principal' es estudiante@convoca.test; si no, uno demo al azar. */
  solicitante?: 'principal';
  /** Para los abiertos: dias que lleva esperando el paso actual. */
  espera?: number;
}

const PLANES: Plan[] = [
  // Del estudiante de prueba: un hackaton cerrado y un congreso en curso este semestre.
  { tramite: 'HACKATON', guion: 'AAIC', evento: 6, integrantes: 2, solicitante: 'principal' },
  { tramite: 'CONGRESO', guion: 'AAAI', evento: 7, integrantes: 0, solicitante: 'principal' },
  // Cerradas (con reporte) y en curso: eventos que ya empezaron.
  { tramite: 'HACKATON', guion: 'AAIC', evento: 1, integrantes: 3 },
  { tramite: 'HACKATON', guion: 'OAAIC', evento: 1, integrantes: 2 },
  { tramite: 'CONGRESO', guion: 'AAAIC', evento: 2, integrantes: 0 },
  { tramite: 'HACKATON', guion: 'AAIC', evento: 3, integrantes: 1 },
  { tramite: 'HACKATON', guion: 'AAIC', evento: 0, integrantes: 2 },
  { tramite: 'CONGRESO', guion: 'AAAIC', evento: 5, integrantes: 0 },
  { tramite: 'HACKATON', guion: 'AAI', evento: 8, integrantes: 3 },
  { tramite: 'CONGRESO', guion: 'AAAI', evento: 4, integrantes: 0 },
  // Aprobadas: algunas de eventos pasados (aun sin iniciar en el sistema), otras futuras.
  { tramite: 'HACKATON', guion: 'AA', evento: 6, integrantes: 3 },
  { tramite: 'CONGRESO', guion: 'AOAA', evento: 7, integrantes: 0 },
  { tramite: 'APOYO_ECONOMICO', guion: 'AA', evento: 7, integrantes: 1 },
  { tramite: 'APOYO_ECONOMICO', guion: 'AA', evento: 6, integrantes: 2 },
  { tramite: 'HACKATON', guion: 'AA', evento: 10, integrantes: 2 },
  { tramite: 'PRACTICAS', guion: 'AA', evento: null, integrantes: 0 },
  // Rechazadas
  { tramite: 'HACKATON', guion: 'AR', evento: 8, integrantes: 1 },
  { tramite: 'APOYO_ECONOMICO', guion: 'R', evento: 3, integrantes: 0 },
  { tramite: 'MOVILIDAD', guion: 'AAR', evento: null, integrantes: 0 },
  { tramite: 'VISITA_TECNICA', guion: 'OR', evento: null, integrantes: 2 },
  // Observadas: esperan al estudiante
  { tramite: 'HACKATON', guion: 'O', evento: 10, integrantes: 2, espera: 1.5 },
  { tramite: 'CONGRESO', guion: 'AO', evento: 11, integrantes: 0, espera: 3 },
  { tramite: 'PRACTICAS', guion: 'O', evento: null, integrantes: 0, espera: 6 },
  { tramite: 'APOYO_ECONOMICO', guion: 'O', evento: 11, integrantes: 1, espera: 2 },
  // En revision: ya firmo al menos un nivel
  { tramite: 'HACKATON', guion: 'A', evento: 10, integrantes: 3, espera: 0.4 },
  { tramite: 'CONGRESO', guion: 'A', evento: 11, integrantes: 0, espera: 2.5 },
  { tramite: 'CONGRESO', guion: 'AA', evento: 11, integrantes: 0, espera: 4 },
  { tramite: 'VISITA_TECNICA', guion: 'A', evento: null, integrantes: 4, espera: 1.2 },
  { tramite: 'MOVILIDAD', guion: 'OA', evento: null, integrantes: 0, espera: 6.5 },
  { tramite: 'APOYO_ECONOMICO', guion: 'A', evento: 10, integrantes: 2, espera: 3.5 },
  // Enviadas: nadie firmo todavia (semaforo verde, ambar y rojo para tutor@; el semaforo cuenta
  // dias habiles, asi que 10 dias corridos siempre son 6 o mas habiles: rojo)
  { tramite: 'HACKATON', guion: '', evento: 10, integrantes: 2, espera: 0.2 },
  { tramite: 'HACKATON', guion: '', evento: 12, integrantes: 1, espera: 1.6 },
  { tramite: 'CONGRESO', guion: '', evento: 11, integrantes: 0, espera: 10 },
  { tramite: 'PRACTICAS', guion: '', evento: null, integrantes: 0, espera: 2.2 },
  { tramite: 'JUSTIFICACION', guion: '', evento: null, integrantes: 0, espera: 0.8 },
  { tramite: 'JUSTIFICACION', guion: '', evento: null, integrantes: 0, espera: 4.5 },
  { tramite: 'APOYO_ECONOMICO', guion: '', evento: 12, integrantes: 1, espera: 1 },
  // Borradores
  { tramite: 'HACKATON', guion: null, evento: 12, integrantes: 1 },
  { tramite: 'VISITA_TECNICA', guion: null, evento: null, integrantes: 0 },
  { tramite: 'CONGRESO', guion: null, evento: 11, integrantes: 0 },
];

const TEXTOS: Record<string, string[]> = {
  nombreEquipo: ['Byte Andino', 'Los Pasqueños', 'Cumbre Dev', 'Altiplano Labs', 'Kernel Panic'],
  retoElegido: ['Trazabilidad', 'Agua segura', 'Movilidad urbana', 'Datos abiertos'],
  propuesta: ['Plataforma de monitoreo con sensores de bajo costo', 'App de alertas tempranas'],
  tituloPonencia: ['Detección de fallas en fajas transportadoras con visión artificial'],
  lineaInvestigacion: ['Ciencia de datos', 'Ingeniería de software', 'Sistemas embebidos'],
  empresa: ['Minera Andina del Centro', 'Cooperativa Agraria Tarma', 'Eléctrica del Centro'],
  direccionEmpresa: ['Av. Los Próceres 120, Cerro de Pasco'],
  contactoEmpresa: ['Ing. Ruth Salazar'],
  cursoVinculado: ['Ingeniería de Software II', 'Base de Datos II'],
  objetivo: ['Conocer la arquitectura de sistemas de control de la planta'],
  universidadDestino: ['Universidad Nacional de Ingeniería', 'Universidad de Chile'],
  paisDestino: ['Perú', 'Chile'],
  programa: ['Programa de movilidad RedPeIS'],
  cursosConvalidar: ['Inteligencia Artificial, Sistemas Distribuidos'],
  ruc: ['20000000001'],
  area: ['Tecnologías de la información'],
  supervisor: ['Ing. Jorge Paucar'],
  correoSupervisor: ['supervisor@example.org'],
  justificacion: ['Pasajes e inscripción para representar a la escuela'],
  otrasFuentes: ['Aporte del equipo'],
  detalle: ['Participación en evento académico regional'],
};

/** Respuestas validas para el formulario del tipo (los archivos se suben aparte). */
function datosPara(campos: Campo[]): {
  datos: Record<string, string | number>;
  archivos: string[];
} {
  const datos: Record<string, string | number> = {};
  const archivos: string[] = [];
  for (const campo of campos) {
    if (campo.tipo === 'archivo') {
      if (campo.obligatorio) archivos.push(campo.clave);
      continue;
    }
    if (!campo.obligatorio && azar() < 0.4) continue;
    if (campo.tipo === 'texto') datos[campo.clave] = uno(TEXTOS[campo.clave] ?? [campo.etiqueta]);
    else if (campo.tipo === 'numero') datos[campo.clave] = entero(12, 30);
    else if (campo.tipo === 'fecha') datos[campo.clave] = fechaLima(enDias(entero(10, 40)));
    else if (campo.tipo === 'seleccion') datos[campo.clave] = uno(campo.opciones ?? []).valor;
  }
  return { datos, archivos };
}

interface Tramite {
  id: number;
  codigo: string;
  esGrupal: boolean;
  permiteMonto: boolean;
  pideFechas: boolean;
  campos: Campo[];
  pasos: PasoCadena[];
}

async function tramites(): Promise<Map<string, Tramite>> {
  const filas = await prisma.tipoTramite.findMany({
    select: {
      id: true,
      codigo: true,
      esGrupal: true,
      permiteMonto: true,
      pideFechas: true,
      esquemaCampos: true,
      pasos: { select: { orden: true, rolAprobador: true, obligatorio: true } },
    },
  });
  return new Map(
    filas.map((t) => [
      t.codigo,
      { ...t, campos: esquemaCamposSchema.parse(t.esquemaCampos), pasos: t.pasos },
    ]),
  );
}

/** Siguiente codigo libre TIPO-ANIO-NNNNNN de la demo (desde el 101, lejos de la base). */
const contadores = new Map<string, number>();
function codigoPara(tramite: string, anio: number): string {
  const clave = `${tramite}-${anio}`;
  const numero = (contadores.get(clave) ?? 100) + 1;
  contadores.set(clave, numero);
  return `${clave}-${String(numero).padStart(6, '0')}`;
}

interface Cuentas {
  principal: number;
  estudiantes: number[];
  tutores: number[];
  docentes: number[];
  director: number;
  decano: number;
}

async function sembrarSolicitudes(eventos: EventoSembrado[], cuentas: Cuentas): Promise<number> {
  const almacen = clienteMinio();
  const tipos = await tramites();
  let creadas = 0;

  for (const plan of PLANES) {
    const tramite = tipos.get(plan.tramite);
    if (!tramite) throw new Error(`Tipo de tramite no sembrado: ${plan.tramite}`);
    const evento = plan.evento === null ? null : (eventos[plan.evento] ?? null);
    const pasos = [...tramite.pasos].sort((a, b) => a.orden - b.orden);
    const guion = plan.guion;

    // --- Tiempos: el envio y una hora para cada letra del guion ---
    const firmas = guion === null ? 0 : guion.replace(/[IC]/g, '').length;
    const huecos = Array.from({ length: firmas }, () => entre(4, 52) * HORA_MS);
    let enviadaEn: Date | null = null;
    if (guion !== null) {
      if (plan.espera !== undefined) {
        // Abierta: la ultima accion fue hace `espera` dias.
        const total = huecos.reduce((a, b) => a + b, 0);
        enviadaEn = new Date(AHORA.getTime() - plan.espera * DIA_MS - total);
      } else if (evento && evento.inicio < AHORA) {
        // Ya decidida para un evento que empezo: todo antes del inicio.
        const total = huecos.reduce((a, b) => a + b, 0);
        enviadaEn = new Date(evento.inicio.getTime() - total - entre(2, 6) * DIA_MS);
      } else {
        const total = huecos.reduce((a, b) => a + b, 0);
        enviadaEn = new Date(AHORA.getTime() - total - entre(1, 10) * DIA_MS);
      }
    }
    const anio = Number(fechaLima(enviadaEn ?? AHORA).slice(0, 4));
    const codigo = codigoPara(plan.tramite, anio);
    if (await prisma.solicitud.findUnique({ where: { codigo }, select: { id: true } })) continue;

    // --- Personas ---
    const solicitanteId =
      plan.solicitante === 'principal' ? cuentas.principal : uno(cuentas.estudiantes);
    const integrantes = new Set<number>();
    while (tramite.esGrupal && integrantes.size < plan.integrantes) {
      const otro = uno(cuentas.estudiantes);
      if (otro !== solicitanteId) integrantes.add(otro);
    }
    const necesitaDocente = pasos.some(
      (p) => p.rolAprobador === 'TUTOR' || p.rolAprobador === 'DOCENTE',
    );
    const docenteDe = pasos.some((p) => p.rolAprobador === 'DOCENTE');
    // tutor@ y docente@ reciben la mayoria: sus tableros son los de la demo.
    const docenteResponsableId = !necesitaDocente
      ? null
      : docenteDe
        ? azar() < 0.7
          ? cuentas.docentes[0]
          : uno(cuentas.docentes)
        : azar() < 0.6
          ? cuentas.tutores[0]
          : uno(cuentas.tutores);
    if (necesitaDocente && docenteResponsableId === undefined) throw new Error('Sin docentes');

    // --- Fechas y monto ---
    const salida = evento ? evento.inicio : enDias(entero(5, 30));
    const retorno = evento ? evento.fin : new Date(salida.getTime() + entero(0, 2) * DIA_MS);
    const montoSolicitado = tramite.permiteMonto ? entero(3, 18) * 100 : null;
    const { datos, archivos } = datosPara(tramite.campos);

    const { id } = await prisma.solicitud.create({
      data: {
        codigo,
        tipoTramiteId: tramite.id,
        eventoId: evento?.id ?? null,
        solicitanteId,
        docenteResponsableId: docenteResponsableId ?? null,
        datos: datos,
        estado: 'BORRADOR',
        fechaSalida: tramite.pideFechas ? new Date(`${fechaLima(salida)}T00:00:00Z`) : null,
        fechaRetorno: tramite.pideFechas ? new Date(`${fechaLima(retorno)}T00:00:00Z`) : null,
        montoSolicitado,
        creadaEn: enviadaEn ? new Date(enviadaEn.getTime() - entre(1, 3) * DIA_MS) : enDias(-1),
      },
      select: { id: true },
    });
    await prisma.participante.create({
      data: { solicitudId: id, usuarioId: solicitanteId, rol: 'LIDER', confirmado: true },
    });
    for (const usuarioId of integrantes) {
      await prisma.participante.create({
        data: { solicitudId: id, usuarioId, rol: 'INTEGRANTE', confirmado: true },
      });
    }
    for (const clave of archivos) {
      datos[clave] = await adjuntarEjemplo(almacen, { id, codigo }, clave);
    }
    await prisma.solicitud.update({ where: { id }, data: { datos: datos } });
    creadas += 1;
    await registrarCodigo(tramite.id, anio, codigo);
    if (guion === null || enviadaEn === null) continue;

    // --- La maquina de estados lleva la solicitud por su guion ---
    let s: Situacion = { estado: 'BORRADOR', pasoActual: null, firmas: [] };
    s = transicion(s, 'enviar', {
      tramite: {
        esquemaCampos: tramite.campos,
        esGrupal: tramite.esGrupal,
        permiteMonto: tramite.permiteMonto,
        pideFechas: tramite.pideFechas,
        pasos,
      },
      datos,
      fechaSalida: tramite.pideFechas ? fechaLima(salida) : null,
      fechaRetorno: tramite.pideFechas ? fechaLima(retorno) : null,
      docenteResponsable:
        docenteResponsableId === undefined || docenteResponsableId === null
          ? null
          : {
              id: docenteResponsableId,
              roles: [
                cuentas.tutores.includes(docenteResponsableId) ? 'TUTOR' : 'DOCENTE',
              ] as Rol[],
            },
      participantes: 1 + integrantes.size,
      solicitaApoyo: tramite.permiteMonto,
      montoSolicitado,
    });

    let momento = enviadaEn.getTime();
    let hashAnterior: string | null = null;
    let ultimaFirma: Date | null = null;
    let indiceHueco = 0;
    let reenviada = false;
    // Al aprobar un tramite con monto, cada paso fija lo que aprueba: el primero lo solicitado
    // o un poco menos; los siguientes, lo mismo o menos. El final es el del ultimo.
    let montoVigente: number | null = null;
    for (const letra of guion) {
      if (letra === 'I') {
        const fechaInicio = evento?.inicio ?? enviadaEn;
        s = transicion(s, 'iniciar', { ahora: fechaInicio, fechaInicio });
        continue;
      }
      if (letra === 'C') {
        s = transicion(s, 'cerrar', { reporteEntregado: true });
        await prisma.reporte.create({
          data: {
            solicitudId: id,
            resumen: 'Participamos en todas las jornadas y presentamos el prototipo al jurado.',
            resultado: uno(['PARTICIPO', 'PARTICIPO', 'FINALISTA', 'GANADOR'] as const),
            enviadoEn: new Date(
              Math.min(AHORA.getTime(), (evento?.fin ?? AHORA).getTime() + 2 * DIA_MS),
            ),
          },
        });
        continue;
      }
      if (s.estado === 'OBSERVADA') {
        s = transicion(s, 'reenviar', {});
        reenviada = true;
      }
      const paso = s.pasoActual;
      const rol = pasos.find((p) => p.orden === paso)?.rolAprobador;
      if (paso === null || !rol) throw new Error(`${codigo}: sin paso pendiente para "${letra}"`);
      const aprobadorId =
        rol === 'DIRECTOR'
          ? cuentas.director
          : rol === 'DECANO'
            ? cuentas.decano
            : docenteResponsableId;
      if (aprobadorId === null || aprobadorId === undefined)
        throw new Error(`${codigo}: sin firmante`);

      momento += huecos[indiceHueco] ?? HORA_MS;
      indiceHueco += 1;
      const firmadaEn = new Date(Math.min(momento, AHORA.getTime() - HORA_MS));
      if (reenviada && ultimaFirma && s.pasoActual !== null) {
        // El estudiante corrigio y reenvio entre la observacion y esta firma.
        await prisma.reenvio.create({
          data: {
            solicitudId: id,
            paso: s.pasoActual,
            reenviadaEn: new Date((ultimaFirma.getTime() + firmadaEn.getTime()) / 2),
          },
        });
        reenviada = false;
      }
      const comentario =
        letra === 'O'
          ? 'Adjunta la constancia firmada por el organizador.'
          : letra === 'R'
            ? 'Las fechas se cruzan con los exámenes parciales.'
            : null;
      const decision = letra === 'A' ? 'APROBADA' : letra === 'O' ? 'OBSERVADA' : 'RECHAZADA';
      s =
        letra === 'A'
          ? transicion(s, 'aprobar', { pasos })
          : letra === 'O'
            ? transicion(s, 'observar', { comentario: comentario ?? '' })
            : transicion(s, 'rechazar', { comentario: comentario ?? '' });

      let montoAprobado: string | null = null;
      if (letra === 'A' && montoSolicitado !== null) {
        const tope: number = montoVigente ?? montoSolicitado;
        const fijado = azar() < 0.5 ? tope : Math.round(tope * 0.8);
        montoVigente = fijado;
        montoAprobado = fijado.toFixed(2);
      }
      // Lo que se observa: la constancia (el archivo del tramite, si pide uno); si no, su
      // primer campo, o las fechas. Toda observacion marca al menos un campo (la API lo exige).
      const observado =
        tramite.campos.find((c) => c.tipo === 'archivo')?.clave ??
        tramite.campos[0]?.clave ??
        (tramite.pideFechas ? 'fechaSalida' : 'participantes');
      const camposObservados = letra === 'O' ? [observado] : [];

      const contenido = {
        solicitudId: id,
        paso,
        aprobadorId,
        decision,
        comentario,
        firmadaEn,
        camposObservados,
        montoAprobado,
      } as const;
      const hashFirma = calcularHashFirma(hashAnterior, contenido);
      await prisma.aprobacion.create({
        data: { ...contenido, camposObservados: [...camposObservados], hashFirma },
      });
      hashAnterior = hashFirma;
      ultimaFirma = firmadaEn;
    }

    // Como la deja la API: el paso pendiente corre desde la ultima firma (o el envio); en
    // OBSERVADA y despues de aprobada no hay paso corriendo.
    const abierta = s.estado === 'ENVIADA' || s.estado === 'EN_REVISION';
    await prisma.solicitud.update({
      where: { id },
      data: {
        estado: s.estado,
        pasoActual: s.pasoActual,
        enviadaEn,
        pasoIniciadoEn: abierta ? (ultimaFirma ?? enviadaEn) : null,
        cerradaEn:
          s.estado === 'CERRADA' || s.estado === 'RECHAZADA' ? (ultimaFirma ?? AHORA) : null,
        // Como la API: el monto de la ultima aprobacion.
        montoAprobado: montoVigente,
      },
    });
  }
  return creadas;
}

async function registrarCodigo(tipoTramiteId: number, anio: number, codigo: string): Promise<void> {
  const numero = Number(codigo.split('-').at(-1));
  await prisma.$executeRaw`
    INSERT INTO correlativos_solicitud (tipo_tramite_id, anio, ultimo)
    VALUES (${tipoTramiteId}, ${anio}, ${numero})
    ON CONFLICT (tipo_tramite_id, anio)
    DO UPDATE SET ultimo = GREATEST(correlativos_solicitud.ultimo, EXCLUDED.ultimo)`;
}

// ---------------------------------------------------------------------------

/** Una base con alumnos reales no recibe alumnos inventados. */
async function exigirBaseSinPadronReal(): Promise<void> {
  const real = `@${DOMINIO_INSTITUCIONAL}`;
  const [padron, cuentas] = await Promise.all([
    prisma.padronEstudiante.count({ where: { correo: { endsWith: real } } }),
    prisma.usuario.count({ where: { email: { endsWith: real } } }),
  ]);
  if (padron + cuentas > 0) {
    throw new Error(
      `Esta base tiene el padron real cargado (${padron} en el padron, ${cuentas} cuentas ${real}): ` +
        'la demo solo corre en bases de tests y demos, para no mezclar alumnos inventados con reales.',
    );
  }
}

/**
 * Los periodos del anio pasado y de este, con nombre de e-UNDAC: el A de marzo a julio y el B
 * de agosto a fin de anio (la demo no conoce el calendario real; en produccion los carga la
 * direccion). Devuelve el nombre del vigente. Una base sembrada antes con el formato viejo
 * (2026-I, 2026-II) se renombra, junto con su presupuesto, en vez de solaparse.
 */
async function sembrarPeriodos(): Promise<string> {
  const anio = Number(fechaLima(AHORA).slice(0, 4));
  for (const a of [anio - 1, anio]) {
    for (const [nombre, viejo, inicio, fin] of [
      [nombrePeriodo(a, 'A'), `${a}-I`, `${a}-03-16`, `${a}-07-31`],
      [nombrePeriodo(a, 'B'), `${a}-II`, `${a}-08-01`, `${a}-12-31`],
    ] as const) {
      await prisma.periodoAcademico.updateMany({ where: { nombre: viejo }, data: { nombre } });
      await prisma.presupuesto.updateMany({ where: { periodo: viejo }, data: { periodo: nombre } });
      await prisma.periodoAcademico.upsert({
        where: { nombre },
        create: {
          nombre,
          inicio: new Date(`${inicio}T00:00:00Z`),
          fin: new Date(`${fin}T00:00:00Z`),
        },
        update: {},
      });
    }
  }
  console.log(`  periodos academicos ${anio - 1} y ${anio}`);
  return nombrePeriodo(anio, Number(fechaLima(AHORA).slice(5, 7)) >= 8 ? 'B' : 'A');
}

async function main(): Promise<void> {
  await exigirBaseSinPadronReal();
  console.log('Sembrando la demo...');
  await sembrarEstudianteDePrueba();
  const ids = await sembrarPersonas();
  const eventos = await sembrarEventos();
  const demo = (email: string): number => {
    const id = ids.get(email);
    if (id === undefined) throw new Error(`Persona demo no sembrada: ${email}`);
    return id;
  };
  const cuentas: Cuentas = {
    principal: await base('estudiante@convoca.test'),
    estudiantes: [...ids].filter(([email]) => email.startsWith('a')).map(([, id]) => id),
    tutores: [
      await base('tutor@convoca.test'),
      await base('tutor2@convoca.test'),
      demo(`tutora.laureano@${DOMINIO}`),
      demo(`tutor.cristobal@${DOMINIO}`),
    ],
    docentes: [await base('docente@convoca.test'), demo(`docente.inga@${DOMINIO}`)],
    director: await base('director@convoca.test'),
    decano: await base('decano@convoca.test'),
  };
  const creadas = await sembrarSolicitudes(eventos, cuentas);
  console.log(
    `  solicitudes demo: ${creadas} nuevas de ${PLANES.length} (las existentes no se tocan)`,
  );

  const semestre = await sembrarPeriodos();
  await prisma.presupuesto.upsert({
    where: { periodo: semestre },
    create: { periodo: semestre, montoTotal: 15000 },
    update: {},
  });
  console.log(`  presupuesto ${semestre}: S/ 15 000`);
  console.log('Demo lista.');
}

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
