import type { EventoResumen, ModalidadEvento, TipoEvento } from '@convoca/compartido';
import { PORTADA } from '@convoca/compartido';
import { memo, useState } from 'react';
import { MODALIDADES, TIPOS_EVENTO } from './catalogos';
import { cx } from './cx';

/**
 * Portadas de los eventos. Siempre ocupan su caja de 1200x630 (aspect-ratio): la imagen nunca
 * empuja el diseno al cargar.
 *
 * - "ancha": la subida en Convoca, recortada a 1200x630 en el navegador.
 * - "logo": la imagen de la fuente (en Devpost, un cuadrado): entera, sobre la generada.
 * - sin imagen, o si la imagen no carga: la portada generada.
 */

const ANCHO = PORTADA.ancho;
const ALTO = PORTADA.alto;

// ---------------------------------------------------------------------------
// Azar con semilla: el mismo evento siempre se dibuja igual; otro del mismo tipo, distinto.
// ---------------------------------------------------------------------------

function hash(texto: string): number {
  let h = 2166136261; // FNV-1a
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32: numeros en [0, 1). */
function azar(semilla: number): () => number {
  let a = semilla;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Azar = () => number;
const entre = (r: Azar, min: number, max: number) => min + r() * (max - min);
const entero = (r: Azar, min: number, max: number) => Math.floor(entre(r, min, max + 1));
const redondo = (n: number) => Math.round(n * 10) / 10;

// ---------------------------------------------------------------------------
// El patron se arma como texto SVG y se muestra como imagen: el navegador lo rasteriza una
// vez y lo decodifica fuera del hilo principal. Ni cientos de nodos en el DOM ni repintados
// al hacer scroll por una cartelera con decenas de tarjetas.
// ---------------------------------------------------------------------------

/** Un trazo: el color de la modalidad, o el cian (uno por portada). */
interface Trazo {
  base: string;
  acento: string;
  fondo: string;
}

type Atributos = Record<string, string | number>;
const el = (etiqueta: string, atributos: Atributos): string =>
  `<${etiqueta} ${Object.entries(atributos)
    .map(([k, v]) => `${k}="${typeof v === 'number' ? redondo(v) : v}"`)
    .join(' ')}/>`;

/** Circuito: pistas en angulo recto y a 45 grados que terminan en un nodo. */
function circuito(r: Azar, t: Trazo): string {
  let svg = '';
  const paso = 36;
  const pistas = entero(r, 8, 12);
  for (let i = 0; i < pistas; i++) {
    let x = Math.round(entre(r, 520, 1160) / paso) * paso;
    let y = Math.round(entre(r, 40, 560) / paso) * paso;
    const puntos = [`${x},${y}`];
    const tramos = entero(r, 2, 4);
    for (let k = 0; k < tramos; k++) {
      const largo = entero(r, 2, 6) * paso;
      const direccion = entero(r, 0, 3);
      if (direccion === 0) x -= largo;
      else if (direccion === 1) y += largo * (r() < 0.5 ? 1 : -1);
      else {
        x -= largo;
        y += largo * (r() < 0.5 ? 1 : -1);
      }
      puntos.push(`${x},${y}`);
    }
    const color = i === 0 ? t.acento : t.base;
    svg += el('polyline', {
      points: puntos.join(' '),
      stroke: color,
      'stroke-width': i === 0 ? 3 : 2,
    });
    svg += el('circle', {
      cx: x,
      cy: y,
      r: i === 0 ? 9 : 6,
      fill: t.fondo,
      stroke: color,
      'stroke-width': 2.5,
    });
  }
  return svg;
}

/** Ondas: arcos concentricos, como un auditorio visto desde arriba. */
function ondas(r: Azar, t: Trazo): string {
  const cx = entre(r, 820, 1120);
  const cy = entre(r, 60, 260);
  const anillos = entero(r, 7, 11);
  const separacion = entre(r, 34, 52);
  let svg = '';
  for (let i = 0; i < anillos; i++) {
    const radio = 50 + i * separacion;
    const desde = entre(r, 40, 120) * (Math.PI / 180);
    const hasta = desde + entre(r, 90, 200) * (Math.PI / 180);
    const p = (a: number) =>
      `${redondo(cx + radio * Math.cos(a))} ${redondo(cy + radio * Math.sin(a))}`;
    const grande = hasta - desde > Math.PI ? 1 : 0;
    svg += el('path', {
      d: `M ${p(desde)} A ${redondo(radio)} ${redondo(radio)} 0 ${grande} 1 ${p(hasta)}`,
      stroke: i === 2 ? t.acento : t.base,
      'stroke-width': i === 2 ? 3 : 2,
      'stroke-dasharray': i % 3 === 1 ? '2 10' : 'none',
    });
  }
  return svg;
}

/** Podio: barras que suben, la mas alta en cian. */
function podio(r: Azar, t: Trazo): string {
  const barras = entero(r, 7, 11);
  const ancho = entre(r, 30, 44);
  const inicio = ANCHO - 60 - barras * (ancho + 14);
  const alturas = Array.from({ length: barras }, () => entre(r, 90, 470));
  const mayor = alturas.indexOf(Math.max(...alturas));
  return alturas
    .map((alto, i) =>
      el('rect', {
        x: inicio + i * (ancho + 14),
        y: ALTO - 40 - alto,
        width: ancho,
        height: alto,
        rx: 6,
        stroke: i === mayor ? t.acento : t.base,
        'stroke-width': 2,
      }),
    )
    .join('');
}

/** Rayos: desde un punto, de largo distinto. */
function rayos(r: Azar, t: Trazo): string {
  const cx = entre(r, 860, 1100);
  const cy = entre(r, 120, 280);
  const cantidad = entero(r, 18, 26);
  let svg = '';
  for (let i = 0; i < cantidad; i++) {
    const angulo = (i / cantidad) * Math.PI * 2 + entre(r, -0.05, 0.05);
    const desde = entre(r, 30, 70);
    const hasta = desde + entre(r, 60, 260);
    svg += el('line', {
      x1: cx + desde * Math.cos(angulo),
      y1: cy + desde * Math.sin(angulo),
      x2: cx + hasta * Math.cos(angulo),
      y2: cy + hasta * Math.sin(angulo),
      stroke: i === 0 ? t.acento : t.base,
      'stroke-width': i === 0 ? 3 : 2,
      'stroke-linecap': 'round',
    });
  }
  return svg;
}

/** Panal: hexagonos, algunos solo insinuados. */
function panal(r: Azar, t: Trazo): string {
  const lado = entre(r, 34, 46);
  const alto = Math.sqrt(3) * lado;
  const marcado = entero(r, 0, 16);
  let svg = '';
  let n = 0;
  for (let col = 0; col < 9; col++) {
    for (let fila = 0; fila < 6; fila++) {
      if (r() < 0.5) continue;
      const x = 640 + col * lado * 1.5;
      const y = 30 + fila * alto + (col % 2 ? alto / 2 : 0);
      if (x > 1180 || y > 600) continue;
      const puntos = Array.from({ length: 6 }, (_, k) => {
        const a = (Math.PI / 3) * k;
        return `${redondo(x + lado * 0.9 * Math.cos(a))},${redondo(y + lado * 0.9 * Math.sin(a))}`;
      }).join(' ');
      svg += el('polygon', {
        points: puntos,
        stroke: n === marcado ? t.acento : t.base,
        'stroke-width': n === marcado ? 3 : 2,
      });
      n++;
    }
  }
  return svg;
}

/** Puntos: una matriz de puntos de tamano variable, como una feria vista de lejos. */
function puntos(r: Azar, t: Trazo): string {
  const paso = entre(r, 36, 46);
  const fx = entre(r, 0.004, 0.012);
  const fy = entre(r, 0.004, 0.012);
  const fase = entre(r, 0, Math.PI * 2);
  let svg = '';
  for (let x = 620; x < 1180; x += paso) {
    for (let y = 40; y < 600; y += paso) {
      const tamano = 2 + 7 * (0.5 + 0.5 * Math.sin(x * fx + y * fy + fase));
      if (tamano < 3.2) continue;
      svg += el('circle', { cx: x, cy: y, r: tamano, stroke: t.base, 'stroke-width': 2 });
    }
  }
  return svg;
}

/** Diagonales: lineas paralelas con cortes. */
function diagonales(r: Azar, t: Trazo): string {
  const cantidad = entero(r, 12, 18);
  const separacion = entre(r, 30, 42);
  let svg = '';
  for (let i = 0; i < cantidad; i++) {
    const x = 560 + i * separacion;
    const corte = entre(r, 0.2, 0.8);
    const largo = entre(r, 260, 520);
    svg += el('line', {
      x1: x,
      y1: 40 + corte * 80,
      x2: x + largo * 0.6,
      y2: 40 + corte * 80 + largo,
      stroke: i === 3 ? t.acento : t.base,
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-dasharray': i % 4 === 0 ? '4 12' : 'none',
    });
  }
  return svg;
}

const PATRONES: Record<TipoEvento, (r: Azar, t: Trazo) => string> = {
  HACKATON: circuito,
  CONGRESO: ondas,
  CONCURSO: podio,
  BECA: rayos,
  TALLER: panal,
  FERIA: puntos,
  OTRO: diagonales,
};

const TOKEN_MODALIDAD: Record<ModalidadEvento, string> = {
  PRESENCIAL: '--presencial',
  VIRTUAL: '--virtual',
  HIBRIDO: '--hibrido',
};

/** El valor de un token de :root (los colores viven en index.css, no aqui). */
function token(nombre: string): string {
  if (typeof document === 'undefined') return '#888';
  return getComputedStyle(document.documentElement).getPropertyValue(nombre).trim() || '#888';
}

interface DatosPortada {
  id: number;
  titulo: string;
  tipo: TipoEvento;
  modalidad: ModalidadEvento;
}

const cache = new Map<string, string>();

/** El patron del evento como data URI. El mismo evento da siempre la misma imagen. */
function imagenDelPatron(evento: DatosPortada): string {
  const clave = `${evento.id}:${evento.titulo}:${evento.tipo}:${evento.modalidad}`;
  const guardada = cache.get(clave);
  if (guardada) return guardada;
  const trazo: Trazo = {
    base: token(TOKEN_MODALIDAD[evento.modalidad]),
    acento: token('--acento'),
    fondo: token('--fondo'),
  };
  const reticula = token('--texto');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ANCHO} ${ALTO}" fill="none">` +
    `<defs><pattern id="r" width="48" height="48" patternUnits="userSpaceOnUse">` +
    `<path d="M48 0H0V48" stroke="${reticula}" stroke-opacity="0.06"/></pattern></defs>` +
    `<rect width="${ANCHO}" height="${ALTO}" fill="url(#r)"/>` +
    `<g stroke-opacity="0.7">${PATRONES[evento.tipo](azar(hash(`${evento.id}:${evento.titulo}`)), trazo)}</g>` +
    `</svg>`;
  const uri = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  cache.set(clave, uri);
  return uri;
}

type EtiquetaTitulo = 'p' | 'h2' | 'h3';

interface OpcionesTexto {
  /** El nombre del evento abajo a la izquierda, sobre tinta. */
  conTitulo?: boolean;
  /** Con que etiqueta va el nombre: h3 cuando hace de titulo de la tarjeta. */
  etiquetaTitulo?: EtiquetaTitulo;
  /** "HACKATÓN · PRESENCIAL" sobre el nombre (quitarlo donde ya se dice al lado). */
  rotulo?: boolean;
}

/**
 * Portada generada: un patron propio del tipo de evento, en el color de su modalidad, con un
 * solo trazo en cian, y el nombre del evento sobre tinta (un degradado apaga el patron ahi).
 */
export const PortadaGenerada = memo(function PortadaGenerada({
  evento,
  conTitulo = false,
  etiquetaTitulo: Titulo = 'p',
  rotulo = true,
  className,
}: OpcionesTexto & {
  evento: DatosPortada;
  className?: string;
}) {
  return (
    <div
      className={cx(
        'relative isolate aspect-[1200/630] w-full overflow-hidden bg-fondo [container-type:inline-size]',
        className,
      )}
    >
      <img
        alt=""
        src={imagenDelPatron(evento)}
        width={ANCHO}
        height={ALTO}
        decoding="async"
        className="absolute inset-0 size-full object-cover"
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(to_right,var(--fondo)_28%,transparent_70%),linear-gradient(to_top,var(--fondo)_4%,transparent_45%)]"
      />
      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1.5 p-4 sm:p-6">
        {rotulo && (
          <p className="font-cifra text-[11px] tracking-[0.08em] text-texto-2 uppercase">
            {TIPOS_EVENTO[evento.tipo]} · {MODALIDADES[evento.modalidad].texto}
          </p>
        )}
        {conTitulo && (
          <Titulo className="line-clamp-3 max-w-[66%] font-titulo text-[clamp(20px,4.6cqw,40px)] leading-[1.1] font-semibold tracking-[-0.01em] text-texto">
            {evento.titulo}
          </Titulo>
        )}
      </div>
    </div>
  );
});

/**
 * La portada de un evento, con la imagen que tenga o la generada. `prioridad` para la que se
 * ve sin hacer scroll (el destacado, el detalle): se pide de inmediato; el resto, al asomar.
 */
export function PortadaEvento({
  evento,
  conTitulo = false,
  etiquetaTitulo,
  rotulo,
  prioridad = false,
  className,
}: OpcionesTexto & {
  evento: DatosPortada & Pick<EventoResumen, 'portada'>;
  prioridad?: boolean;
  className?: string;
}) {
  const [fallo, setFallo] = useState(false);
  const portada = fallo ? null : evento.portada;
  const carga = prioridad ? 'eager' : 'lazy';
  const alFallar = () => {
    setFallo(true);
  };

  if (portada?.forma === 'ancha') {
    return (
      <div className={cx('relative aspect-[1200/630] w-full overflow-hidden bg-fondo', className)}>
        <img
          src={portada.url}
          alt=""
          width={ANCHO}
          height={ALTO}
          loading={carga}
          decoding="async"
          fetchPriority={prioridad ? 'high' : 'auto'}
          onError={alFallar}
          className="absolute inset-0 size-full object-cover"
        />
      </div>
    );
  }
  if (portada?.forma === 'logo') {
    return (
      <div className={cx('relative', className)}>
        <PortadaGenerada evento={evento} rotulo={rotulo} className="h-full" />
        <div className="absolute inset-0 flex items-center justify-end p-[6%]">
          <img
            src={portada.url}
            alt=""
            width={300}
            height={300}
            loading={carga}
            decoding="async"
            onError={alFallar}
            className="aspect-square h-[64%] w-auto rounded-tarjeta border border-borde-fuerte bg-superficie object-contain"
          />
        </div>
      </div>
    );
  }
  return (
    <PortadaGenerada
      evento={evento}
      conTitulo={conTitulo}
      etiquetaTitulo={etiquetaTitulo}
      rotulo={rotulo}
      className={className}
    />
  );
}
