import { esquemaCamposSchema } from '@convoca/compartido';
import type { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { prisma } from '../../lib/prisma.js';
import type { TipoTramitePublico } from './tipos-tramite.schema.js';

export const selectTipoTramite = {
  id: true,
  codigo: true,
  nombre: true,
  descripcion: true,
  esquemaCampos: true,
  requiereEvento: true,
  pideFechas: true,
  esGrupal: true,
  permiteMonto: true,
  generaConstancia: true,
  tiposEvento: true,
  pasos: {
    orderBy: { orden: 'asc' },
    select: { orden: true, rolAprobador: true, obligatorio: true, diasLimite: true },
  },
} satisfies Prisma.TipoTramiteSelect;

export type FilaTipoTramite = Prisma.TipoTramiteGetPayload<{ select: typeof selectTipoTramite }>;

/**
 * esquemaCampos es Json en la base: se valida al leerlo. Un esquema invalido es un
 * error de configuracion (500), no del usuario.
 */
export function aTipoPublico({
  id: _id,
  esquemaCampos,
  ...fila
}: FilaTipoTramite): TipoTramitePublico {
  const resultado = esquemaCamposSchema.safeParse(esquemaCampos);
  if (!resultado.success) {
    throw new Error(`esquemaCampos invalido en el tipo de tramite ${fila.codigo}`);
  }
  return { ...fila, esquemaCampos: resultado.data };
}

export async function listarTiposTramite(): Promise<TipoTramitePublico[]> {
  const filas = await prisma.tipoTramite.findMany({
    where: { activo: true },
    orderBy: { nombre: 'asc' },
    select: selectTipoTramite,
  });
  return filas.map(aTipoPublico);
}

export async function obtenerTipoTramite(codigo: string): Promise<TipoTramitePublico> {
  const fila = await prisma.tipoTramite.findFirst({
    where: { codigo, activo: true },
    select: selectTipoTramite,
  });
  if (!fila) throw AppError.noEncontrado('Tipo de tramite no encontrado');
  return aTipoPublico(fila);
}
