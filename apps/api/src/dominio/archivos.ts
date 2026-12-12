/**
 * Adjuntos: que tipos se aceptan y como se reconocen por su contenido (no por la cabecera
 * Content-Type ni por la extension, que dice lo que el cliente quiera). Puro: sin Node.
 */

export const TIPOS_ADJUNTO = ['application/pdf', 'image/png', 'image/jpeg'] as const;
export type TipoAdjunto = (typeof TIPOS_ADJUNTO)[number];

/** 10 MB. */
export const MAXIMO_ADJUNTO_BYTES = 10 * 1024 * 1024;

export const NOMBRE_TIPO: Record<TipoAdjunto, string> = {
  'application/pdf': 'PDF',
  'image/png': 'PNG',
  'image/jpeg': 'JPG',
};

/** Los primeros bytes de cada formato ("numero magico"). */
const FIRMAS: { tipo: TipoAdjunto; bytes: number[] }[] = [
  { tipo: 'application/pdf', bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // %PDF-
  { tipo: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { tipo: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
];

/**
 * Hasta donde se busca %PDF-. Acrobat acepta la cabecera dentro del primer KB, y algunos
 * escaneres y generadores escriben bytes antes de ella; PNG y JPG si van al principio.
 */
export const PDF_CABECERA_HASTA = 1024;

const empiezaEn = (contenido: Uint8Array, bytes: number[], desde: number): boolean =>
  bytes.every((b, i) => contenido[desde + i] === b);

/**
 * El tipo que dicen los bytes, o null si no es uno de los admitidos. PNG y JPG tienen que
 * empezar con su firma; un PDF, tenerla completa dentro de los primeros 1024 bytes.
 */
export function tipoPorContenido(contenido: Uint8Array): TipoAdjunto | null {
  for (const { tipo, bytes } of FIRMAS) {
    if (tipo !== 'application/pdf') {
      if (empiezaEn(contenido, bytes, 0)) return tipo;
      continue;
    }
    const ultimoInicio = Math.min(PDF_CABECERA_HASTA, contenido.length) - bytes.length;
    for (let desde = 0; desde <= ultimoInicio; desde++) {
      if (empiezaEn(contenido, bytes, desde)) return tipo;
    }
  }
  return null;
}

/**
 * El tipo de imagen de una portada por sus bytes: PNG, JPG o WebP (RIFF....WEBP). null si
 * no es ninguna de las tres.
 */
export function tipoDeImagen(
  contenido: Uint8Array,
): 'image/png' | 'image/jpeg' | 'image/webp' | null {
  const primera = tipoPorContenido(contenido);
  if (primera === 'image/png' || primera === 'image/jpeg') return primera;
  const riff = [0x52, 0x49, 0x46, 0x46]; // RIFF
  const webp = [0x57, 0x45, 0x42, 0x50]; // WEBP, despues de los 4 bytes del tamano
  return contenido.length >= 12 && empiezaEn(contenido, riff, 0) && empiezaEn(contenido, webp, 8)
    ? 'image/webp'
    : null;
}

export const esTipoAdjunto = (tipo: string): tipo is TipoAdjunto =>
  (TIPOS_ADJUNTO as readonly string[]).includes(tipo);

/**
 * Nombre de archivo tal como se guarda y se muestra: forma Unicode compuesta (NFC; macOS
 * manda las tildes descompuestas), sin carpetas, sin caracteres de control y con los
 * espacios juntos.
 */
export function limpiarNombreArchivo(nombre: string): string {
  const ultimo = nombre.normalize('NFC').split(/[\\/]/).at(-1) ?? '';
  return ultimo
    .replace(/\p{Cc}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Respaldo ASCII para filename= de Content-Disposition (los clientes viejos no leen filename*). */
export function nombreAscii(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\]/g, '_');
}

/** Valor de filename*= (RFC 8187): UTF-8 en porcentajes, tambien ' ( ) y *. */
export const nombreRfc8187 = (nombre: string): string =>
  encodeURIComponent(nombre).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
