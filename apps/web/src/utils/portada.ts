/**
 * Portada de un evento en el navegador: se recorta a 1200x630 y se reduce antes de subirla,
 * con canvas (sin librerias). La API vuelve a revisar el tipo por los bytes.
 */
import type { ModalidadEvento, TipoEvento } from '@convoca/compartido';
import { PORTADA } from '@convoca/compartido';
import { MODALIDADES, TIPOS_EVENTO } from '../ui/catalogos';
import { imagenDelPatron } from './patron-portada';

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

const variable = (nombre: string, respaldo: string): string =>
  getComputedStyle(document.documentElement).getPropertyValue(nombre).trim() || respaldo;

/**
 * La portada generada de un evento que se publica sin imagen, dibujada en un canvas y lista
 * para subir como PNG, igual que una portada subida: asi todo evento propio llega a WhatsApp
 * con su imagen. Es la misma que dibuja `PortadaGenerada` (patron del tipo, color de la
 * modalidad, el degradado que apaga el patron y el rotulo «HACKATÓN · PRESENCIAL»), sin el
 * nombre: la cartelera y las vistas previas ya lo ponen debajo de la imagen. Todavia no hay id,
 * asi que el patron sale del nombre (id 0). null si el navegador no pudo dibujarla.
 */
export async function portadaGeneradaPng(evento: {
  titulo: string;
  tipo: TipoEvento;
  modalidad: ModalidadEvento;
}): Promise<Blob | null> {
  const { ancho, alto } = PORTADA;
  const patron = new Image(ancho, alto);
  patron.src = imagenDelPatron({ id: 0, ...evento });
  try {
    await patron.decode();
  } catch {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = ancho;
  canvas.height = alto;
  const c = canvas.getContext('2d');
  if (!c) return null;
  const fondo = variable('--fondo', '#070b15');
  c.fillStyle = fondo;
  c.fillRect(0, 0, ancho, alto);
  c.drawImage(patron, 0, 0, ancho, alto);
  // El mismo degradado de PortadaGenerada: tinta a la izquierda y abajo.
  const transparente = 'rgba(0,0,0,0)';
  const izquierda = c.createLinearGradient(0, 0, ancho, 0);
  izquierda.addColorStop(0.28, fondo);
  izquierda.addColorStop(0.7, transparente);
  c.fillStyle = izquierda;
  c.fillRect(0, 0, ancho, alto);
  const abajo = c.createLinearGradient(0, alto, 0, 0);
  abajo.addColorStop(0.04, fondo);
  abajo.addColorStop(0.45, transparente);
  c.fillStyle = abajo;
  c.fillRect(0, 0, ancho, alto);
  const fuente = `500 22px ${variable('--font-cifra', 'monospace')}`;
  await document.fonts.load(fuente).catch(() => undefined);
  c.font = fuente;
  c.letterSpacing = '1.8px';
  c.fillStyle = variable('--texto-2', '#a9b4c8');
  c.textBaseline = 'alphabetic';
  const rotulo = `${TIPOS_EVENTO[evento.tipo]} · ${MODALIDADES[evento.modalidad].texto}`;
  c.fillText(rotulo.toUpperCase(), 48, alto - 48);
  const png = await comoBlob(canvas, 'image/png', 1);
  if (png?.type === 'image/png' && png.size <= PORTADA.maximoBytes) return png;
  return archivoDePortada(canvas);
}
