import { motion } from 'motion/react';

export interface Barra {
  clave: string;
  etiqueta: string;
  valor: number;
  /** Texto encima de la barra; por defecto el valor. */
  texto?: string;
  resaltada?: boolean;
}

const COLUMNA = 66; // ancho de cada columna en unidades del viewBox
const ALTO = 110; // alto maximo de una barra
const ARRIBA = 22; // espacio para el valor
const ABAJO = 24; // espacio para la etiqueta

/**
 * Columnas verticales en SVG hecho a mano, proporcional (no se deforma: el texto escala con
 * el grafico). Crecen desde la base al entrar en vista, con el valor escrito encima: el
 * color nunca es lo unico que informa. Una tabla oculta repite los datos para lectores de
 * pantalla.
 */
export function Barras({ datos, titulo }: { datos: Barra[]; titulo: string }) {
  const maximo = Math.max(1, ...datos.map((d) => d.valor));
  const ancho = Math.max(1, datos.length) * COLUMNA;
  const base = ARRIBA + ALTO;

  return (
    <figure>
      <svg viewBox={`0 0 ${ancho} ${base + ABAJO}`} aria-hidden className="h-auto max-h-56 w-full">
        <line x1="0" x2={ancho} y1={base + 0.5} y2={base + 0.5} className="stroke-tinta/20" />
        {datos.map((d, i) => {
          const alto = d.valor === 0 ? 0 : Math.max(2, (d.valor / maximo) * ALTO);
          const centro = i * COLUMNA + COLUMNA / 2;
          return (
            <g key={d.clave}>
              <motion.rect
                x={centro - COLUMNA * 0.3}
                width={COLUMNA * 0.6}
                y={base - alto}
                height={alto}
                rx="3"
                className={d.resaltada ? 'fill-apoyo' : 'fill-tinta/28'}
                style={{ transformBox: 'fill-box', transformOrigin: 'bottom' }}
                initial={{ scaleY: 0 }}
                whileInView={{ scaleY: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1], delay: i * 0.04 }}
              />
              <text
                x={centro}
                y={base - alto - 7}
                textAnchor="middle"
                className="fill-tinta font-cifra text-[13px] tabular-nums"
              >
                {d.texto ?? d.valor}
              </text>
              <text
                x={centro}
                y={base + 17}
                textAnchor="middle"
                className={
                  d.resaltada ? 'fill-tinta text-[12px] font-semibold' : 'fill-tinta/60 text-[12px]'
                }
              >
                {d.etiqueta}
              </text>
            </g>
          );
        })}
      </svg>
      <table className="sr-only">
        <caption>{titulo}</caption>
        <tbody>
          {datos.map((d) => (
            <tr key={d.clave}>
              <th scope="row">{d.etiqueta}</th>
              <td>{d.texto ?? d.valor}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
