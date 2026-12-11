/**
 * Contraste AA de cada nivel de superficie, calculado en el navegador con los valores reales
 * de los tokens (index.css). Lo muestra la galeria y lo comprueba e2e/galeria.spec.ts.
 *
 * Peor fondo posible bajo una capa: la tinta del fondo + la luz de arriba + una linea mayor y
 * una menor de la reticula superpuestas. Para la capa flotante se mide ademas con texto claro
 * pasando por debajo, sin contar el desenfoque (que solo puede mejorar el resultado).
 */

type Rgba = [number, number, number, number];
type Rgb = [number, number, number];

function leer(variable: string): Rgba {
  const valor = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(valor);
  if (hex?.[1]) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[/,]\s*([\d.]+))?\s*\)$/i.exec(
    valor,
  );
  if (rgb) {
    return [
      Number(rgb[1]),
      Number(rgb[2]),
      Number(rgb[3]),
      rgb[4] === undefined ? 1 : Number(rgb[4]),
    ];
  }
  throw new Error(`No se pudo leer ${variable}: "${valor}"`);
}

/** Pinta `arriba` (con su alfa) sobre `abajo` (opaco). */
function sobre(arriba: Rgba, abajo: Rgb): Rgb {
  const a = arriba[3];
  return [0, 1, 2].map((i) => (arriba[i] ?? 0) * a + (abajo[i] ?? 0) * (1 - a)) as Rgb;
}

function luminancia([r, g, b]: Rgb): number {
  const canal = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

export function contraste(a: Rgb, b: Rgb): number {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x) as [number, number];
  return (claro + 0.05) / (oscuro + 0.05);
}

const rgb = (c: Rgba): Rgb => [c[0], c[1], c[2]];

/** Tokens de texto que se miden, con el minimo que deben cumplir. */
export const TEXTOS = [
  { token: '--texto', minimo: 4.5, uso: 'texto' },
  { token: '--texto-2', minimo: 4.5, uso: 'texto secundario' },
  { token: '--texto-3', minimo: 3, uso: 'iconos, desactivado (no texto necesario)' },
  { token: '--acento', minimo: 4.5, uso: 'enlaces y acento' },
  { token: '--vivo', minimo: 4.5, uso: 'cifras vivas' },
  { token: '--apoyo', minimo: 4.5, uso: 'verificado, en curso' },
  { token: '--aprobado', minimo: 4.5, uso: 'aprobado' },
  { token: '--observado', minimo: 4.5, uso: 'observado' },
  { token: '--rechazado', minimo: 4.5, uso: 'rechazado, errores' },
] as const;

export interface Fila {
  capa: string;
  fondo: string;
  medidas: { token: string; valor: number; minimo: number; cumple: boolean }[];
}

export function medirCapas(): Fila[] {
  const fondo = rgb(leer('--fondo'));
  const texto = rgb(leer('--texto'));
  const peorBajo = sobre(
    leer('--reticula-menor'),
    sobre(leer('--reticula-mayor'), sobre(leer('--luz-alta'), fondo)),
  );
  const casos: { capa: string; fondo: string; color: Rgb }[] = [
    { capa: 'fondo', fondo: 'reticula', color: peorBajo },
    { capa: 'superficie', fondo: 'reticula', color: sobre(leer('--superficie'), peorBajo) },
    { capa: 'elevada', fondo: 'reticula', color: sobre(leer('--elevada'), peorBajo) },
    { capa: 'flotante', fondo: 'reticula', color: sobre(leer('--flotante'), peorBajo) },
    { capa: 'flotante', fondo: 'texto claro debajo', color: sobre(leer('--flotante'), texto) },
  ];
  return casos.map(({ capa, fondo: bajo, color }) => ({
    capa,
    fondo: bajo,
    medidas: TEXTOS.map(({ token, minimo }) => {
      const valor = contraste(rgb(leer(token)), color);
      return { token, valor, minimo, cumple: valor >= minimo };
    }),
  }));
}

/** Texto `--invertido` sobre los rellenos solidos (boton principal, aprobar, puntos). */
export function medirRellenos(): { relleno: string; valor: number; cumple: boolean }[] {
  const invertido = rgb(leer('--invertido'));
  return ['--acento', '--vivo', '--aprobado', '--observado', '--rechazado', '--texto'].map(
    (relleno) => {
      const valor = contraste(invertido, rgb(leer(relleno)));
      return { relleno, valor, cumple: valor >= 4.5 };
    },
  );
}
