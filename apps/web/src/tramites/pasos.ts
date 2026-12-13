/**
 * Los pasos del formulario de una solicitud y a cual lleva «Corregir». Salen del tipo de
 * tramite (datos, no codigo): si un tipo no es grupal no hay paso de participantes; si no
 * pide archivos, no hay paso de documentos. La revision siempre esta.
 */
import {
  camposObservables,
  type Campo,
  type CampoObservable,
  type FirmaSolicitud,
  type TipoTramitePublico,
} from '@convoca/compartido';

export type PasoFormulario = 'datos' | 'participantes' | 'documentos' | 'revision';

export const NOMBRE_PASO: Record<PasoFormulario, string> = {
  datos: 'Datos',
  participantes: 'Participantes',
  documentos: 'Documentos',
  revision: 'Revisión',
};

const esArchivo = (c: Campo) => c.tipo === 'archivo';

/** Lo que gobierna el tramite y va en columnas (evento, docente, fechas, monto). */
export const pideBasicos = (tipo: TipoTramitePublico): boolean =>
  tipo.requiereEvento ||
  tipo.tiposEvento.length > 0 ||
  tipo.pideFechas ||
  tipo.permiteMonto ||
  tipo.pasos.some((p) => p.rolAprobador === 'TUTOR' || p.rolAprobador === 'DOCENTE');

export function pasosDelFormulario(tipo: TipoTramitePublico): PasoFormulario[] {
  const pasos: PasoFormulario[] = [];
  if (pideBasicos(tipo) || tipo.esquemaCampos.some((c) => !esArchivo(c))) pasos.push('datos');
  if (tipo.esGrupal) pasos.push('participantes');
  if (tipo.esquemaCampos.some(esArchivo)) pasos.push('documentos');
  pasos.push('revision');
  return pasos;
}

/** Minusculas, sin tildes, solo letras: para comparar palabras. */
const palabras = (texto: string): string[] =>
  texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length >= 4);

/** Dos palabras "son la misma" si comparten las primeras 5 letras (adjunten/adjunto). */
const raiz = (p: string) => p.slice(0, 5);

const PISTAS: Record<Exclude<PasoFormulario, 'revision'>, string[]> = {
  datos: ['fecha', 'evento', 'docente', 'monto', 'salida', 'retorno', 'dias'],
  participantes: ['integrante', 'participante', 'companero', 'grupo', 'equipo', 'alumnos', 'lista'],
  documentos: ['adjunto', 'adjunta', 'documento', 'archivo', 'escaneo', 'imagen', 'foto', 'firma'],
};

/** Etiqueta de cada campo que se puede marcar, por su clave. */
export const etiquetasDe = (tipo: TipoTramitePublico): Record<string, string> =>
  Object.fromEntries(camposObservables(tipo).map((c) => [c.clave, c.etiqueta]));

/** Los campos que marco quien observo, con su etiqueta y su paso, en el orden del formulario. */
export function camposMarcados(
  firma: Pick<FirmaSolicitud, 'camposObservados'> | undefined,
  tipo: TipoTramitePublico,
): CampoObservable[] {
  const marcados = new Set(firma?.camposObservados ?? []);
  return camposObservables(tipo).filter((c) => marcados.has(c.clave));
}

/**
 * A que paso lleva «Corregir»: al del primer campo marcado. Una observacion sin campos
 * (anterior a poder marcarlos) cae en las palabras de su comentario (pasoParaCorregir).
 */
export function pasoDeLaObservacion(
  firma: Pick<FirmaSolicitud, 'camposObservados' | 'comentario'> | undefined,
  tipo: TipoTramitePublico,
): PasoFormulario {
  const pasos = pasosDelFormulario(tipo);
  const marcado = camposMarcados(firma, tipo)
    .map((c) => c.paso)
    .sort((a, b) => pasos.indexOf(a) - pasos.indexOf(b))[0];
  return marcado && pasos.includes(marcado)
    ? marcado
    : pasoParaCorregir(firma?.comentario ?? null, tipo);
}

/**
 * Respaldo para observaciones viejas, sin campos marcados: el paso que mas se parece a la
 * observacion. Se comparan sus palabras con las pistas de cada paso y con las etiquetas de
 * sus campos («Indiquen el reto…» lleva al campo «Reto o categoría…», en Datos). Si nada
 * coincide, al primer paso.
 */
export function pasoParaCorregir(
  comentario: string | null,
  tipo: TipoTramitePublico,
): PasoFormulario {
  const pasos = pasosDelFormulario(tipo);
  const primero = pasos[0] ?? 'revision';
  if (!comentario) return primero;
  const dichas = new Set(palabras(comentario).map(raiz));
  let mejor: PasoFormulario = primero;
  let puntaje = 0;
  for (const paso of pasos) {
    if (paso === 'revision') continue;
    const etiquetas = tipo.esquemaCampos
      .filter((c) => (paso === 'documentos' ? esArchivo(c) : paso === 'datos' && !esArchivo(c)))
      .flatMap((c) => palabras(c.etiqueta));
    const candidatas = new Set([...PISTAS[paso], ...etiquetas].map(raiz));
    const coincidencias = [...dichas].filter((p) => candidatas.has(p)).length;
    if (coincidencias > puntaje) {
      mejor = paso;
      puntaje = coincidencias;
    }
  }
  return mejor;
}
