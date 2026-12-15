import {
  CLASES_FILA,
  DOMINIO_INSTITUCIONAL,
  clasificarFilas,
  contarClases,
  correoInstitucional,
  esCorreoInstitucional,
  nombrePropio,
  type ClaseFila,
  type ExistenteEnPadron,
  type TipoPadron,
} from '@convoca/compartido';
import { fechaLima } from '../../dominio/tiempo-lima.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { leerArchivoPadron, plantillaPadronXlsx } from '../../lib/lectores-padron.js';
import { prisma, transaccion, type ClienteTransaccion } from '../../lib/prisma.js';
import type {
  DatosEstudiantePadron,
  EstudiantePadron,
  FilaPadron,
  FilaRevisada,
  ListadoPadron,
  ListarPadronQuery,
  ResultadoImportar,
  ResultadoQuitar,
} from './padron.schema.js';
import { cerradoEnDemo } from '../../lib/demo.js';

// La demo lleva solo estudiantes inventados: no se sube un padron (seria el real).
const SIN_PADRON_REAL =
  'En la demo no se carga el padrón: tiene solo estudiantes inventados. Puedes agregar uno a mano.';

/**
 * Padron de estudiantes y docentes: solo quien esta aqui puede crear su cuenta. Del padron se
 * guarda tipo, apellidos, nombres, correo institucional, año de ingreso (estudiantes) y estado;
 * nada mas.
 */

const CAMPOS = {
  id: true,
  tipo: true,
  apellidoPaterno: true,
  apellidoMaterno: true,
  nombres: true,
  correo: true,
  anioIngreso: true,
  estado: true,
} as const;

const anioActual = (): number => Number(fechaLima(new Date()).slice(0, 4));

const noEncontrado = (): AppError => AppError.noEncontrado('Esa persona no está en el padrón');

// ---------------------------------------------------------------------------
// Lista
// ---------------------------------------------------------------------------

export async function listarPadron({
  q,
  tipo,
  anio,
  estado,
}: ListarPadronQuery): Promise<ListadoPadron> {
  const condiciones: Prisma.PadronEstudianteWhereInput[] = [];
  if (tipo) condiciones.push({ tipo });
  if (anio) condiciones.push({ anioIngreso: anio });
  if (estado) condiciones.push({ estado });
  for (const palabra of (q ?? '').split(/\s+/).filter(Boolean)) {
    condiciones.push({
      OR: [
        { apellidoPaterno: { contains: palabra, mode: 'insensitive' } },
        { apellidoMaterno: { contains: palabra, mode: 'insensitive' } },
        { nombres: { contains: palabra, mode: 'insensitive' } },
        { correo: { contains: palabra.toLowerCase() } },
      ],
    });
  }
  const [estudiantes, grupos, tipos] = await Promise.all([
    prisma.padronEstudiante.findMany({
      where: { AND: condiciones },
      orderBy: [
        { tipo: 'asc' },
        { anioIngreso: { sort: 'desc', nulls: 'last' } },
        { apellidoPaterno: 'asc' },
        { apellidoMaterno: 'asc' },
        { nombres: 'asc' },
      ],
      select: CAMPOS,
    }),
    prisma.padronEstudiante.groupBy({
      by: ['anioIngreso', 'estado'],
      where: { tipo: 'ESTUDIANTE' },
      _count: true,
    }),
    prisma.padronEstudiante.groupBy({
      by: ['tipo'],
      where: { estado: { not: 'RETIRADO' } },
      _count: true,
    }),
  ]);

  const porAnio = new Map<number, ListadoPadron['porAnio'][number]>();
  for (const g of grupos) {
    if (g.anioIngreso === null) continue;
    const fila = porAnio.get(g.anioIngreso) ?? {
      anio: g.anioIngreso,
      pendientes: 0,
      registrados: 0,
      retirados: 0,
    };
    if (g.estado === 'PENDIENTE') fila.pendientes += g._count;
    else if (g.estado === 'REGISTRADO') fila.registrados += g._count;
    else fila.retirados += g._count;
    porAnio.set(g.anioIngreso, fila);
  }
  return {
    estudiantes,
    total: estudiantes.length,
    porAnio: [...porAnio.values()].sort((a, b) => b.anio - a.anio),
    porTipo: {
      ESTUDIANTE: tipos.find((t) => t.tipo === 'ESTUDIANTE')?._count ?? 0,
      DOCENTE: tipos.find((t) => t.tipo === 'DOCENTE')?._count ?? 0,
    },
  };
}

// ---------------------------------------------------------------------------
// Importar: leer -> revisar (vista previa) -> importar
// ---------------------------------------------------------------------------

/** Lee un archivo (PDF de e-UNDAC, .xlsx o .csv) en memoria; no lo guarda. */
export async function leerArchivo(
  datos: Buffer,
  nombre: string,
  tipo: TipoPadron,
): Promise<FilaPadron[]> {
  cerradoEnDemo(SIN_PADRON_REAL);
  return leerArchivoPadron(datos, nombre, tipo);
}

async function padronPorCorreo(
  correos: string[],
  tx?: ClienteTransaccion,
): Promise<Map<string, ExistenteEnPadron>> {
  const consulta = {
    where: { correo: { in: [...new Set(correos)] } },
    select: { correo: true, apellidoPaterno: true, apellidoMaterno: true, nombres: true },
  } satisfies Prisma.PadronEstudianteFindManyArgs;
  const filas = tx
    ? await tx.padronEstudiante.findMany(consulta)
    : await prisma.padronEstudiante.findMany(consulta);
  return new Map(filas.map(({ correo, ...persona }) => [correo, persona]));
}

/** Correos que tendra cada fila (el suyo o el de la regla), para buscarlos en el padron. */
const correosDe = (filas: FilaPadron[]): string[] =>
  filas
    .map((f) =>
      f.correo
        ? f.correo.trim().toLowerCase()
        : f.apellidoPaterno && f.nombres
          ? correoInstitucional(f)
          : '',
    )
    .filter(Boolean);

export async function revisarFilas(
  filas: FilaPadron[],
): Promise<{ filas: FilaRevisada[]; cuenta: Record<ClaseFila, number> }> {
  const revisadas = clasificarFilas(filas, await padronPorCorreo(correosDe(filas)), anioActual());
  return { filas: revisadas, cuenta: contarClases(revisadas) };
}

/**
 * Guarda las filas confirmadas en una sola transaccion. Se vuelven a clasificar contra el
 * padron de ese momento: si alguna ya no es "nueva" (otro admin importo lo mismo, o el
 * cliente mando una fila con conflicto), no se guarda ninguna.
 */
export async function importarFilas(filas: FilaPadron[]): Promise<ResultadoImportar> {
  cerradoEnDemo(SIN_PADRON_REAL);
  try {
    return await transaccion(async (tx) => {
      // Un import a la vez: dos admins confirmando a la vez no pueden duplicar a nadie.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('padron_estudiantes'))`;
      const revisadas = clasificarFilas(
        filas,
        await padronPorCorreo(correosDe(filas), tx),
        anioActual(),
      );
      const conProblema = revisadas.filter((f) => f.clase !== 'NUEVA');
      if (conProblema.length > 0) {
        throw new AppError(
          409,
          'PADRON_CON_CONFLICTOS',
          `${conProblema.length} ${conProblema.length === 1 ? 'fila ya no es nueva' : 'filas ya no son nuevas'}: revisa la vista previa otra vez.`,
          conProblema.slice(0, 20).map((f) => ({
            origen: f.origen,
            clase: f.clase,
            texto: CLASES_FILA[f.clase].texto,
          })),
        );
      }
      const { count } = await tx.padronEstudiante.createMany({
        data: revisadas.map((f) => ({
          tipo: f.tipo,
          apellidoPaterno: f.apellidoPaterno,
          apellidoMaterno: f.apellidoMaterno,
          nombres: f.nombres,
          correo: f.correo ?? '',
          // clasificarFilas ya dejo el año solo en los estudiantes (y les exige uno).
          anioIngreso: f.tipo === 'ESTUDIANTE' ? f.anioIngreso : null,
        })),
      });
      return { importados: count };
    });
  } catch (error) {
    throw traducirUnico(error);
  }
}

function traducirUnico(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    return AppError.conflicto('Ese correo ya está en el padrón');
  }
  return error;
}

export function plantilla(): Promise<Buffer> {
  return plantillaPadronXlsx();
}

// ---------------------------------------------------------------------------
// Alta, edicion y baja de uno en uno
// ---------------------------------------------------------------------------

function normalizar(datos: DatosEstudiantePadron): Omit<EstudiantePadron, 'id' | 'estado'> {
  const persona = {
    tipo: datos.tipo,
    apellidoPaterno: nombrePropio(datos.apellidoPaterno),
    apellidoMaterno: datos.apellidoMaterno ? nombrePropio(datos.apellidoMaterno) : null,
    nombres: nombrePropio(datos.nombres),
    anioIngreso: datos.tipo === 'ESTUDIANTE' ? datos.anioIngreso : null,
  };
  const correo = datos.correo?.trim().toLowerCase() || correoInstitucional(persona);
  if (!esCorreoInstitucional(correo) || !/^[a-z0-9._-]+@/.test(correo)) {
    throw AppError.solicitudInvalida(`El correo debe ser @${DOMINIO_INSTITUCIONAL}`);
  }
  if (persona.anioIngreso !== null && persona.anioIngreso > anioActual()) {
    throw AppError.solicitudInvalida('El año de ingreso no puede ser futuro');
  }
  return { ...persona, correo };
}

export async function agregarEstudiante(datos: DatosEstudiantePadron): Promise<EstudiantePadron> {
  const fila = normalizar(datos);
  const existente = await prisma.padronEstudiante.findUnique({
    where: { correo: fila.correo },
    select: { estado: true },
  });
  if (existente) {
    throw AppError.conflicto(
      existente.estado === 'RETIRADO'
        ? `${fila.correo} está en el padrón como retirado: usa «Reincorporar».`
        : `${fila.correo} ya está en el padrón`,
    );
  }
  try {
    return await prisma.padronEstudiante.create({ data: fila, select: CAMPOS });
  } catch (error) {
    throw traducirUnico(error);
  }
}

/**
 * Corrige los datos de un estudiante. Si ya tiene cuenta, su nombre y su correo de acceso
 * cambian con el padron (en la misma transaccion).
 */
export async function editarEstudiante(
  id: number,
  datos: DatosEstudiantePadron,
): Promise<EstudiantePadron> {
  const fila = normalizar(datos);
  try {
    return await transaccion(async (tx) => {
      const actual = await tx.padronEstudiante.findUnique({
        where: { id },
        select: { usuarioId: true, tipo: true },
      });
      if (!actual) throw noEncontrado();
      // Su cuenta nacio con los roles de su tipo: cambiarlo dejaria roles que no le tocan.
      if (actual.tipo !== fila.tipo) {
        throw AppError.conflicto(
          'No se cambia de estudiante a docente (ni al revés): quítalo del padrón y agrégalo de nuevo.',
        );
      }
      const actualizado = await tx.padronEstudiante.update({
        where: { id },
        data: fila,
        select: CAMPOS,
      });
      if (actual.usuarioId !== null) {
        await tx.usuario.update({
          where: { id: actual.usuarioId },
          data: {
            email: fila.correo,
            nombres: fila.nombres,
            apellidos: [fila.apellidoPaterno, fila.apellidoMaterno].filter(Boolean).join(' '),
          },
        });
      }
      return actualizado;
    });
  } catch (error) {
    throw traducirUnico(error);
  }
}

/**
 * Quita del padron: quien no tiene cuenta se borra; quien ya la tiene pasa a RETIRADO, su
 * cuenta se desactiva (y se cierran sus sesiones) y su historial se conserva.
 */
export async function quitarEstudiantes(ids: number[]): Promise<ResultadoQuitar> {
  return transaccion(async (tx) => {
    const filas = await tx.padronEstudiante.findMany({
      where: { id: { in: ids } },
      select: { id: true, usuarioId: true, estado: true },
    });
    if (filas.length !== new Set(ids).size) throw noEncontrado();

    const sinCuenta = filas.filter((f) => f.usuarioId === null).map((f) => f.id);
    const conCuenta = filas.filter((f) => f.usuarioId !== null && f.estado !== 'RETIRADO');
    const usuarios = conCuenta.map((f) => f.usuarioId).filter((u): u is number => u !== null);

    const { count: borrados } = await tx.padronEstudiante.deleteMany({
      where: { id: { in: sinCuenta } },
    });
    const { count: retirados } = await tx.padronEstudiante.updateMany({
      where: { id: { in: conCuenta.map((f) => f.id) } },
      data: { estado: 'RETIRADO' },
    });
    if (usuarios.length > 0) {
      await tx.usuario.updateMany({ where: { id: { in: usuarios } }, data: { activo: false } });
      await tx.tokenRefresh.updateMany({
        where: { usuarioId: { in: usuarios }, revocadoEn: null },
        data: { revocadoEn: new Date() },
      });
    }
    return { borrados, retirados };
  });
}

/** Vuelve al padron a un RETIRADO (retoma la carrera): su cuenta, si la tenia, se reactiva. */
export async function reincorporarEstudiante(id: number): Promise<EstudiantePadron> {
  return transaccion(async (tx) => {
    const actual = await tx.padronEstudiante.findUnique({
      where: { id },
      select: { estado: true, usuarioId: true },
    });
    if (!actual) throw noEncontrado();
    if (actual.estado !== 'RETIRADO') {
      throw AppError.conflicto('Solo se reincorpora a un estudiante retirado');
    }
    if (actual.usuarioId !== null) {
      await tx.usuario.update({ where: { id: actual.usuarioId }, data: { activo: true } });
    }
    return tx.padronEstudiante.update({
      where: { id },
      data: { estado: actual.usuarioId === null ? 'PENDIENTE' : 'REGISTRADO' },
      select: CAMPOS,
    });
  });
}
