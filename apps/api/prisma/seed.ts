/**
 * Semilla base de desarrollo. Idempotente: se puede correr N veces y deja la base en
 * el mismo estado (upsert por codigo / email / claves unicas).
 *
 * Uso: make seed   (o: cd apps/api && npx prisma db seed)
 *
 * Solo personal de prueba (tutor, docente, director, decano, promotor, secretaria y admin),
 * el catalogo de tramites, cursos y eventos. Ningun estudiante: los estudiantes reales se
 * registran solos desde el padron, y los inventados (estudiante@convoca.test y los de la
 * demo) son de seed-demo.ts, que solo corre en bases de tests y demos.
 *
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
} from '../src/generated/prisma/client.js';
import { hashPassword } from '../src/lib/password.js';
import { cargarFuentes, cargarTramites } from './catalogo.js';
import { normalizarEtiqueta } from '@convoca/compartido';
import { fechaLima } from '../src/dominio/tiempo-lima.js';

// En produccion solo corre la demo (CONVOCA_DEMO=true), con su propia contrasena.
const DEMO_EN_PRODUCCION =
  process.env.NODE_ENV === 'production' && process.env.CONVOCA_DEMO === 'true';
if (process.env.NODE_ENV === 'production' && !DEMO_EN_PRODUCCION) {
  console.error(
    'La semilla crea usuarios con contrasena conocida: no se ejecuta en produccion ' +
      '(salvo la demo, con CONVOCA_DEMO=true).',
  );
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('Falta DATABASE_URL');
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
/** Para la semilla demo (seed-demo.ts), que corre despues de esta y usa la misma conexion. */
export { prisma as prismaSemilla };

/**
 * La contrasena de las cuentas sembradas. En desarrollo y tests, la de siempre (esta en el
 * README). En la demo de produccion, DEMO_PASSWORD: nunca la del README, nunca escrita aqui.
 */
export const PASSWORD_PRUEBAS = contrasenaDeLaSemilla();
/** Para los mensajes de la consola: la de produccion no se escribe nunca. */
export const PASSWORD_A_LA_VISTA = DEMO_EN_PRODUCCION ? 'la de DEMO_PASSWORD' : PASSWORD_PRUEBAS;

function contrasenaDeLaSemilla(): string {
  if (!DEMO_EN_PRODUCCION) return 'Convoca2026!';
  const contrasena = process.env.DEMO_PASSWORD ?? '';
  if (contrasena.length < 12 || contrasena === 'Convoca2026!') {
    console.error('La demo en produccion necesita DEMO_PASSWORD: 12 caracteres o mas, propia.');
    process.exit(1);
  }
  return contrasena;
}
const PERIODO_ACTUAL = '26B';
const CICLO_ACTUAL = 7;
export const INICIO_VIGENCIA = new Date('2026-01-01');

/** El texto sin tildes ni dieresis (la ñ se queda): asi estaban los titulos sembrados antes. */
export const sinTildes = (texto: string): string =>
  texto
    .normalize('NFD')
    .replace(/[\u0301\u0308]/gu, '')
    .normalize('NFC');

const DIA_MS = 24 * 60 * 60 * 1000;
const HORA_MS = 60 * 60 * 1000;

/**
 * La hackaton de prueba: del miercoles de la semana que viene (al menos 7 dias desde hoy, en
 * Lima) al viernes, de 08:00 a 18:00; la inscripcion cierra el viernes anterior. Relativa a
 * hoy para que la semilla nunca quede con el evento en el pasado. e2e/apoyo.ts repite la
 * cuenta (fechasDeLaHackaton) para llenar el permiso con esas fechas.
 */
export function fechasDeLaHackaton(hoy = new Date()): { inicio: Date; fin: Date; cierre: Date } {
  const dia = new Date(`${fechaLima(hoy)}T00:00:00Z`);
  const hastaMiercoles = (3 - dia.getUTCDay() + 7) % 7;
  const miercoles = new Date(dia.getTime() + (7 + hastaMiercoles) * DIA_MS);
  return {
    inicio: new Date(miercoles.getTime() + 13 * HORA_MS), // 08:00 en Lima
    fin: new Date(miercoles.getTime() + 2 * DIA_MS + 23 * HORA_MS), // viernes 18:00
    // viernes anterior, 23:59:59 en Lima
    cierre: new Date(miercoles.getTime() - 4 * DIA_MS + 5 * HORA_MS - 1000),
  };
}

// ---------------------------------------------------------------------------
// 1. Tipos de tramite
// ---------------------------------------------------------------------------

export async function sembrarTramites(): Promise<void> {
  await cargarTramites(prisma);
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

/** Inventado; solo lo siembra seed-demo.ts (ver sembrarEstudianteDePrueba). */
const ESTUDIANTE_DE_PRUEBA: DefinicionUsuario = {
  rol: RolUsuario.ESTUDIANTE,
  nombres: 'Luis Alberto',
  apellidos: 'Quispe Huamán',
  codigoAlumno: '2021100045',
  ciclo: CICLO_ACTUAL,
  telefono: '987654321',
};

const USUARIOS: DefinicionUsuario[] = [
  {
    rol: RolUsuario.PROMOTOR,
    nombres: 'Carmen Rosa',
    apellidos: 'Ticse Ramos',
    telefono: '987654322',
  },
  { rol: RolUsuario.DOCENTE, nombres: 'Jorge Luis', apellidos: 'Espinoza Rojas' },
  { rol: RolUsuario.TUTOR, nombres: 'María Elena', apellidos: 'Cárdenas Soto' },
  // Segundo tutor: no es docente responsable de ninguna solicitud sembrada, sirve para
  // comprobar que un tutor solo firma las solicitudes donde es el responsable.
  {
    rol: RolUsuario.TUTOR,
    email: 'tutor2@convoca.test',
    nombres: 'Pedro Pablo',
    apellidos: 'Huaringa Lazo',
  },
  { rol: RolUsuario.DIRECTOR, nombres: 'Raúl Antonio', apellidos: 'Meza Villanueva' },
  { rol: RolUsuario.DECANO, nombres: 'Víctor Hugo', apellidos: 'Palacios Ríos' },
  { rol: RolUsuario.SECRETARIA, nombres: 'Rosa Isabel', apellidos: 'Galarza Ponce' },
  { rol: RolUsuario.ADMIN, nombres: 'Administrador', apellidos: 'Convoca' },
];

const emailDe = (rol: RolUsuario): string => `${rol.toLowerCase()}@convoca.test`;

async function sembrarUsuarios(
  lista: DefinicionUsuario[] = USUARIOS,
): Promise<Map<RolUsuario, number>> {
  const ids = new Map<RolUsuario, number>();
  const passwordHash = await hashPassword(PASSWORD_PRUEBAS);

  for (const { rol, ...persona } of lista) {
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
  console.log(`  usuarios: ${lista.length} (contrasena: ${PASSWORD_A_LA_VISTA})`);
  return ids;
}

// ---------------------------------------------------------------------------
// 3. Cursos y horarios (las matriculas son del estudiante de prueba de seed-demo.ts)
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
    nombre: 'Ingeniería de Software II',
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

/** El mismo periodo con el nombre de antes de usar el formato de e-UNDAC. */
const PERIODO_ANTERIOR = '2026-II';

async function sembrarCursos(usuarios: Map<RolUsuario, number>): Promise<void> {
  // Una base sembrada con el nombre viejo se renombra en vez de duplicar cursos y matriculas.
  await prisma.curso.updateMany({
    where: { periodo: PERIODO_ANTERIOR, codigo: { in: CURSOS.map((c) => c.codigo) } },
    data: { periodo: PERIODO_ACTUAL },
  });
  await prisma.matricula.updateMany({
    where: { periodo: PERIODO_ANTERIOR, curso: { codigo: { in: CURSOS.map((c) => c.codigo) } } },
    data: { periodo: PERIODO_ACTUAL },
  });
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
  }
  console.log(`  cursos ${PERIODO_ACTUAL}: ${CURSOS.length}`);
}

/** Matricula al estudiante en todos los cursos del periodo actual. */
async function matricularEnTodo(estudianteId: number): Promise<void> {
  const cursos = await prisma.curso.findMany({
    where: { periodo: PERIODO_ACTUAL, codigo: { in: CURSOS.map((c) => c.codigo) } },
    select: { id: true },
  });
  for (const { id } of cursos) {
    const matricula = { usuarioId: estudianteId, cursoId: id, periodo: PERIODO_ACTUAL };
    await prisma.matricula.upsert({
      where: { usuarioId_cursoId_periodo: matricula },
      create: matricula,
      update: { estado: 'ACTIVA' },
    });
  }
}

// ---------------------------------------------------------------------------
// 4. Eventos de ejemplo
// ---------------------------------------------------------------------------

// Los nombres se guardan normalizados (minuscula, sin tildes), igual que los que
// crea la API (normalizarEtiqueta de @convoca/compartido).
const ETIQUETAS = [
  { nombre: 'Inteligencia Artificial', color: '#7c3aed' },
  { nombre: 'Minería', color: '#b45309' },
  { nombre: 'Desarrollo de Software', color: '#2563eb' },
  { nombre: 'Investigación', color: '#059669' },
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

  // Fechas relativas a hoy (ver fechasDeLaHackaton): los dos eventos caen en dias de clase y
  // se cruzan con los horarios sembrados arriba, para probar el calculo de clases afectadas.
  const { inicio, fin, cierre } = fechasDeLaHackaton();
  const eventos = [
    {
      titulo: 'Hackatón Andina de Innovación Minera 2026',
      tipo: TipoEvento.HACKATON,
      descripcion:
        'Hackatón de 48 horas para proponer soluciones digitales a problemas de seguridad, trazabilidad y medio ambiente en la minería de la sierra central.',
      organizador: 'Consorcio Tecnológico de la Sierra Central',
      modalidad: ModalidadEvento.PRESENCIAL,
      sede: 'Centro de Convenciones de Huancayo',
      ciudad: 'Huancayo',
      // De miercoles a viernes (08:00 a 18:00 hora de Lima)
      fechaInicio: inicio,
      fechaFin: fin,
      inscripcionCierra: cierre,
      costo: 0,
      urlOficial: 'https://example.org/hackaton-andina-2026',
      otorgaCertificado: true,
      premio: 'S/ 10 000 para el primer puesto y pasantía en empresa auspiciadora',
      requisitos:
        'Equipos de 3 a 5 estudiantes de pregrado.\nAl menos un integrante de sexto semestre o más.\nLaptop propia y DNI vigente.',
      requiereViaje: true,
      estado: EstadoEvento.VERIFICADO,
      verificadoPorId: idDe(usuarios, RolUsuario.DIRECTOR),
      etiquetas: ['Minería', 'Inteligencia Artificial', 'Desarrollo de Software'],
    },
    {
      titulo: 'Congreso Peruano de Estudiantes de Computación e Informática 2026',
      tipo: TipoEvento.CONGRESO,
      descripcion:
        'Encuentro nacional de estudiantes con ponencias, pósteres y talleres sobre ingeniería de software, ciencia de datos e investigación aplicada.',
      organizador: 'Red Peruana de Escuelas de Computación',
      modalidad: ModalidadEvento.HIBRIDO,
      sede: 'Auditorio central',
      ciudad: 'Arequipa',
      // De lunes a miercoles de la semana siguiente a la hackaton
      fechaInicio: new Date(inicio.getTime() + 5 * DIA_MS),
      fechaFin: new Date(fin.getTime() + 5 * DIA_MS - HORA_MS),
      inscripcionCierra: new Date(cierre.getTime() + 3 * DIA_MS),
      costo: 150,
      urlOficial: 'https://example.org/congreso-computacion-2026',
      otorgaCertificado: true,
      premio: null,
      requiereViaje: true,
      estado: EstadoEvento.PENDIENTE,
      verificadoPorId: null,
      etiquetas: ['Investigación', 'Desarrollo de Software'],
    },
  ];

  for (const { etiquetas: nombres, ...evento } of eventos) {
    const datos = { ...evento, pais: 'Perú', moneda: 'PEN', creadoPorId: promotorId };
    // Por su titulo, o por el mismo sin tildes: el de bases sembradas antes, que se corrige.
    const existente = await prisma.evento.findFirst({
      where: { titulo: { in: [evento.titulo, sinTildes(evento.titulo)] }, fuenteId: null },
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

export function clienteMinio(): { minio: MinioClient; bucket: string } {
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
export async function adjuntarEjemplo(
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
    select: { id: true, fechaInicio: true, fechaFin: true },
  });
  const inicio = hackaton.fechaInicio;
  const fin = hackaton.fechaFin;
  // El miercoles pasado (entre 1 y 7 dias atras): la justificacion es de ese dia y las dos
  // se enviaron esa manana, 09:00 en Lima. Relativo a hoy, como la hackaton.
  const { inicio: proximoMiercoles } = fechasDeLaHackaton();
  const miercolesPasado = new Date(proximoMiercoles.getTime() - 14 * DIA_MS);
  const diaPasado = new Date(`${fechaLima(miercolesPasado)}T00:00:00Z`);
  const enviada = new Date(miercolesPasado.getTime() + HORA_MS);

  const solicitudes = [
    {
      // Cadena TUTOR -> DIRECTOR: firma primero la tutora responsable (tutor@), no tutor2@.
      codigo: 'HACKATON-2026-000001',
      tramite: 'HACKATON',
      eventoId: hackaton.id,
      docenteResponsableId: idDe(usuarios, RolUsuario.TUTOR),
      // Un dia antes y uno despues de la hackaton (columnas de fecha, sin hora)
      fechaSalida: new Date(`${fechaLima(new Date(inicio.getTime() - DIA_MS))}T00:00:00Z`),
      fechaRetorno: new Date(`${fechaLima(new Date(fin.getTime() + DIA_MS))}T00:00:00Z`),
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
      fechaSalida: diaPasado,
      fechaRetorno: diaPasado,
      datos: {
        motivo: 'SALUD',
        detalle: 'Cita médica programada',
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
      enviadaEn: enviada,
      pasoIniciadoEn: enviada,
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
  await cargarFuentes(prisma, { autoVerificar: true, actualizar: true });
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
  const { inicio: miercoles } = fechasDeLaHackaton();
  const viernes = new Date(miercoles.getTime() - 13 * HORA_MS + 30 * DIA_MS);
  const datos = {
    titulo: 'Global Climate Data Hackathon',
    tipo: TipoEvento.HACKATON,
    descripcion:
      'Hackatón en línea para construir herramientas abiertas con datos climáticos públicos. Equipos de hasta 4 personas.',
    organizador: 'Open Climate Collective',
    modalidad: ModalidadEvento.VIRTUAL,
    sede: null,
    ciudad: null,
    pais: 'Internacional',
    // Del viernes 09:00 al domingo 18:00 (Lima), cuatro semanas despues de la hackaton de
    // prueba; la inscripcion cierra el sabado anterior a las 23:59:59.
    fechaInicio: new Date(viernes.getTime() + 14 * HORA_MS),
    fechaFin: new Date(viernes.getTime() + 2 * DIA_MS + 23 * HORA_MS),
    inscripcionCierra: new Date(viernes.getTime() - 5 * DIA_MS + 5 * HORA_MS - 1000),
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

/**
 * El estudiante inventado estudiante@convoca.test, matriculado en los cursos y con dos
 * solicitudes enviadas. Solo para tests y demos: lo llama seed-demo.ts, nunca la base.
 */
export async function sembrarEstudianteDePrueba(): Promise<void> {
  const [estudiante] = [...(await sembrarUsuarios([ESTUDIANTE_DE_PRUEBA]))];
  if (!estudiante) throw new Error('No se sembro el estudiante de prueba');
  const [, estudianteId] = estudiante;
  await matricularEnTodo(estudianteId);
  const usuarios = new Map<RolUsuario, number>([[RolUsuario.ESTUDIANTE, estudianteId]]);
  for (const rol of [RolUsuario.TUTOR, RolUsuario.DOCENTE]) {
    const { id } = await prisma.usuario.findUniqueOrThrow({
      where: { email: emailDe(rol) },
      select: { id: true },
    });
    usuarios.set(rol, id);
  }
  await sembrarSolicitudes(usuarios);
}

async function main(): Promise<void> {
  console.log('Sembrando base de datos...');
  await sembrarTramites();
  const usuarios = await sembrarUsuarios();
  await sembrarCursos(usuarios);
  await sembrarEventos(usuarios);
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
