/**
 * Aviso a los inscritos cuando cambia cuando o donde es un evento VERIFICADO. Lo usan
 * la API (edicion del DIRECTOR) y el agregador (cambios de la fuente). Aqui se decide
 * que cambio y que se dice; cada uno persiste las filas en su transaccion.
 */

/** Lo que un inscrito necesita saber si cambia, con su nombre para el aviso. */
export const CAMPOS_LOGISTICA = {
  fechaInicio: 'Inicio',
  fechaFin: 'Fin',
  inscripcionCierra: 'Cierre de inscripciones',
  sede: 'Sede',
  ciudad: 'Ciudad',
} as const;

export type CampoLogistica = keyof typeof CAMPOS_LOGISTICA;

/** Un valor que se puede guardar en una columna JSON. */
export type ValorJson =
  string | number | boolean | null | ValorJson[] | { [clave: string]: ValorJson };
export type ValoresLogistica = Record<CampoLogistica, Date | string | null>;

const NOMBRES = Object.keys(CAMPOS_LOGISTICA) as CampoLogistica[];
export const ACCION_CAMBIO_LOGISTICA = 'EVENTO_CAMBIO_LOGISTICA';

type Valor = Date | string | null | undefined;

function mismoValor(a: Valor, b: Valor): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return (a ?? null) === (b ?? null);
}

const aJson = (valor: Valor): string | null =>
  valor instanceof Date ? valor.toISOString() : (valor ?? null);

const formatoFecha = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  dateStyle: 'long',
  timeStyle: 'short',
});

const legible = (valor: Valor): string =>
  valor instanceof Date ? formatoFecha.format(valor) : (valor ?? 'sin definir');

/** Campos de logistica que cambian; los ausentes en `despues` no cuentan. */
export function camposLogisticaCambiados(
  antes: ValoresLogistica,
  despues: Partial<ValoresLogistica>,
): CampoLogistica[] {
  return NOMBRES.filter((c) => despues[c] !== undefined && !mismoValor(antes[c], despues[c]));
}

export interface AvisoCambioLogistica {
  /** Para cada fila de notificaciones (canal APP). */
  notificacion: { titulo: string; cuerpo: string; enlace: string };
  /** Para la fila de auditoria (accion ACCION_CAMBIO_LOGISTICA). */
  auditoria: { antes: Record<string, ValorJson>; despues: Record<string, ValorJson> };
}

export function avisoCambioLogistica(
  evento: { id: number; titulo: string },
  antes: ValoresLogistica,
  despues: Partial<ValoresLogistica>,
  cambiados: CampoLogistica[],
  inscritosAvisados: number,
): AvisoCambioLogistica {
  const detalle = cambiados
    .map((c) => `${CAMPOS_LOGISTICA[c]}: ${legible(antes[c])} -> ${legible(despues[c])}`)
    .join('\n');
  return {
    notificacion: {
      titulo: `Cambio en "${evento.titulo}"`.slice(0, 200),
      cuerpo: `El evento en el que estas inscrito cambio:\n${detalle}`,
      enlace: `/eventos/${evento.id}`,
    },
    auditoria: {
      antes: Object.fromEntries(cambiados.map((c) => [c, aJson(antes[c])])),
      despues: {
        ...Object.fromEntries(cambiados.map((c) => [c, aJson(despues[c])])),
        camposModificados: cambiados,
        inscritosAvisados,
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Avisos dentro de la app (notificaciones, canal APP)
// ---------------------------------------------------------------------------

export interface AvisoApp<TFecha = string> {
  id: number;
  titulo: string;
  cuerpo: string;
  /** Ruta de la web a la que lleva, p. ej. "/tramites/12". */
  enlace: string | null;
  leida: boolean;
  creadaEn: TFecha;
}

export interface ListaAvisos<TFecha = string> {
  avisos: AvisoApp<TFecha>[];
  noLeidos: number;
}
