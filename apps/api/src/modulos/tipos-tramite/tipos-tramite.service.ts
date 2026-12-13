import { esquemaCamposSchema } from '@convoca/compartido';
import type { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { prisma } from '../../lib/prisma.js';
import type { TipoTramiteCatalogo, TipoTramitePublico } from './tipos-tramite.schema.js';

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

/**
 * Cuanto tarda de verdad cada tipo: la mediana, en horas, desde el primer envio hasta la ultima
 * firma de los tramites aprobados (APROBADA y los que siguieron: EN_CURSO, CERRADA). Incluye
 * el tiempo que el estudiante tardo en corregir si lo observaron: es lo que se espera de
 * verdad. Mediana y no promedio: un tramite que se quedo trabado semanas no infla la cifra.
 * Un tipo sin tramites aprobados no aparece.
 */
async function medianasPorTipo(): Promise<Map<number, number>> {
  const filas = await prisma.$queryRaw<{ tipoId: number; horas: number }[]>`
    SELECT s.tipo_tramite_id AS "tipoId",
           (percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM f.ultima - s.enviada_en)) / 3600)::float8 AS horas
      FROM solicitudes s
      JOIN LATERAL (
        SELECT max(a.firmada_en) AS ultima FROM aprobaciones a WHERE a.solicitud_id = s.id
      ) f ON f.ultima IS NOT NULL
     WHERE s.estado IN ('APROBADA', 'EN_CURSO', 'CERRADA')
       AND s.enviada_en IS NOT NULL
     GROUP BY s.tipo_tramite_id`;
  return new Map(filas.map((f) => [f.tipoId, Math.round(f.horas * 10) / 10]));
}

export async function listarTiposTramite(): Promise<TipoTramiteCatalogo[]> {
  const [filas, medianas] = await Promise.all([
    prisma.tipoTramite.findMany({
      where: { activo: true },
      orderBy: { nombre: 'asc' },
      select: selectTipoTramite,
    }),
    medianasPorTipo(),
  ]);
  return filas.map((fila) => ({
    ...aTipoPublico(fila),
    medianaHoras: medianas.get(fila.id) ?? null,
  }));
}

export async function obtenerTipoTramite(codigo: string): Promise<TipoTramitePublico> {
  const fila = await prisma.tipoTramite.findFirst({
    where: { codigo, activo: true },
    select: selectTipoTramite,
  });
  if (!fila) throw AppError.noEncontrado('Tipo de tramite no encontrado');
  return aTipoPublico(fila);
}
