import { fechaDeColumna } from '../../dominio/tiempo-lima.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { prisma } from '../../lib/prisma.js';
import type { PeriodoAcademico, PeriodoNuevo } from './periodos.schema.js';

const select = { id: true, nombre: true, inicio: true, fin: true } as const;

const aPeriodo = (fila: {
  id: number;
  nombre: string;
  inicio: Date;
  fin: Date;
}): PeriodoAcademico => ({
  id: fila.id,
  nombre: fila.nombre,
  inicio: fechaDeColumna(fila.inicio),
  fin: fechaDeColumna(fila.fin),
});

const columnas = (p: PeriodoNuevo) => ({
  nombre: p.nombre,
  inicio: new Date(`${p.inicio}T00:00:00Z`),
  fin: new Date(`${p.fin}T00:00:00Z`),
});

/** Nombre repetido o fechas que pisan otro periodo: 409 con un mensaje que se entiende. */
function traducir(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw new AppError(409, 'PERIODO_DUPLICADO', 'Ya hay un periodo con ese nombre');
  }
  const texto = error instanceof Error ? error.message : '';
  if (texto.includes('periodos_academicos_sin_solaparse')) {
    throw new AppError(409, 'PERIODO_SOLAPADO', 'Esas fechas se cruzan con otro periodo');
  }
  throw error;
}

export async function listarPeriodos(): Promise<PeriodoAcademico[]> {
  const filas = await prisma.periodoAcademico.findMany({ orderBy: { inicio: 'desc' }, select });
  return filas.map(aPeriodo);
}

export async function crearPeriodo(datos: PeriodoNuevo): Promise<PeriodoAcademico> {
  try {
    return aPeriodo(await prisma.periodoAcademico.create({ data: columnas(datos), select }));
  } catch (error) {
    return traducir(error);
  }
}

export async function editarPeriodo(id: number, datos: PeriodoNuevo): Promise<PeriodoAcademico> {
  if (!(await prisma.periodoAcademico.count({ where: { id } }))) {
    throw AppError.noEncontrado('Periodo no encontrado');
  }
  try {
    return aPeriodo(
      await prisma.periodoAcademico.update({ where: { id }, data: columnas(datos), select }),
    );
  } catch (error) {
    return traducir(error);
  }
}

export async function borrarPeriodo(id: number): Promise<void> {
  const { count } = await prisma.periodoAcademico.deleteMany({ where: { id } });
  if (count === 0) throw AppError.noEncontrado('Periodo no encontrado');
}

/**
 * El periodo que contiene un dia de Lima ("AAAA-MM-DD"), o null si no hay ninguno cargado
 * para esa fecha. Lo usan los tableros.
 */
export async function periodoDelDia(dia: string): Promise<PeriodoAcademico | null> {
  const fecha = new Date(`${dia}T00:00:00Z`);
  const fila = await prisma.periodoAcademico.findFirst({
    where: { inicio: { lte: fecha }, fin: { gte: fecha } },
    select,
  });
  return fila && aPeriodo(fila);
}
