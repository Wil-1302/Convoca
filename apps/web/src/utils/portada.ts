/**
 * Portada de un evento en el navegador: se recorta a 1200x630 y se reduce antes de subirla,
 * con canvas (sin librerias). La API vuelve a revisar el tipo por los bytes.
 */
import { PORTADA } from '@convoca/compartido';

export interface Recorte {
  sx: number;
  sy: number;
  ancho: number;
  alto: number;
}

/**
 * El trozo de la imagen original que llena 1200x630 sin deformarse ("cover"). `encuadre`
 * (0 a 1) mueve el corte: arriba/abajo si sobra alto, izquierda/derecha si sobra ancho.
 */
export function recorteCover(anchoOrigen: number, altoOrigen: number, encuadre = 0.5): Recorte {
  const proporcion = PORTADA.ancho / PORTADA.alto;
  const e = Math.min(1, Math.max(0, encuadre));
  if (anchoOrigen / altoOrigen > proporcion) {
    const ancho = Math.round(altoOrigen * proporcion);
    return { sx: Math.round((anchoOrigen - ancho) * e), sy: 0, ancho, alto: altoOrigen };
  }
  const alto = Math.round(anchoOrigen / proporcion);
  return { sx: 0, sy: Math.round((altoOrigen - alto) * e), ancho: anchoOrigen, alto };
}

/** Si al recortar sobra alto (el encuadre mueve arriba/abajo) o ancho. */
export const sobraAlto = (anchoOrigen: number, altoOrigen: number): boolean =>
  anchoOrigen / altoOrigen <= PORTADA.ancho / PORTADA.alto;

/** Dibuja el recorte en el canvas, a 1200x630. */
export function dibujarPortada(
  canvas: HTMLCanvasElement,
  imagen: ImageBitmap,
  encuadre: number,
): void {
  canvas.width = PORTADA.ancho;
  canvas.height = PORTADA.alto;
  const contexto = canvas.getContext('2d');
  if (!contexto) return;
  const r = recorteCover(imagen.width, imagen.height, encuadre);
  contexto.imageSmoothingQuality = 'high';
  contexto.drawImage(imagen, r.sx, r.sy, r.ancho, r.alto, 0, 0, PORTADA.ancho, PORTADA.alto);
}

const comoBlob = (canvas: HTMLCanvasElement, tipo: string, calidad: number) =>
  new Promise<Blob | null>((resolver) => {
    canvas.toBlob(resolver, tipo, calidad);
  });

/**
 * El canvas como archivo para subir: WebP si el navegador lo sabe hacer (si no, JPG), bajando
 * la calidad hasta que quepa en el tope de la API.
 */
export async function archivoDePortada(canvas: HTMLCanvasElement): Promise<Blob | null> {
  for (const calidad of [0.86, 0.75, 0.6, 0.45]) {
    let blob = await comoBlob(canvas, 'image/webp', calidad);
    // Safari viejo devuelve PNG cuando no sabe hacer WebP.
    if (blob?.type !== 'image/webp') blob = await comoBlob(canvas, 'image/jpeg', calidad);
    if (blob && blob.size <= PORTADA.maximoBytes) return blob;
  }
  return null;
}
