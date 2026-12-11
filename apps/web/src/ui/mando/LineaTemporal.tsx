import { mesesDe, type EventoSemestre, type Semestre } from '@convoca/compartido';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { fechaCorta, isoDeLima, mesCorto } from '../../utils/formato';

const ANCHO = 600;
const ALTO = 64;
const EJE = 34;

const diaANumero = (dia: string): number => new Date(`${dia}T12:00:00Z`).getTime();

/**
 * El semestre en una linea: un tick por mes, un punto por evento verificado (relleno si
 * fuiste con permiso aprobado, hueco si no) y la marca de hoy. SVG hecho a mano; la lista
 * de debajo dice lo mismo en texto y lleva a cada evento.
 */
export function LineaTemporal({
  semestre,
  eventos,
}: {
  semestre: Semestre;
  eventos: EventoSemestre[];
}) {
  const inicio = diaANumero(semestre.desde);
  const fin = diaANumero(semestre.hasta);
  const x = (dia: string) => ((diaANumero(dia) - inicio) / (fin - inicio)) * ANCHO;
  const hoy = isoDeLima(new Date());
  const hoyDentro = hoy >= semestre.desde && hoy <= semestre.hasta;

  return (
    <figure className="flex flex-col gap-3">
      <svg viewBox={`-8 0 ${ANCHO + 16} ${ALTO}`} aria-hidden className="h-auto w-full">
        <line x1="0" x2={ANCHO} y1={EJE} y2={EJE} className="stroke-tinta/25" />
        {mesesDe(semestre).map((mes) => {
          const px = x(`${mes}-01`);
          return (
            <g key={mes}>
              <line x1={px} x2={px} y1={EJE - 5} y2={EJE + 5} className="stroke-tinta/30" />
              <text x={px + 4} y={ALTO - 6} className="fill-tinta/55 text-[13px]">
                {mesCorto(mes)}
              </text>
            </g>
          );
        })}
        {hoyDentro && (
          <g>
            <line
              x1={x(hoy)}
              x2={x(hoy)}
              y1="4"
              y2={EJE + 10}
              className="stroke-tinta/70"
              strokeDasharray="3 3"
            />
            <text
              x={x(hoy)}
              y="12"
              textAnchor="middle"
              className="fill-tinta text-[11px] font-semibold"
            >
              hoy
            </text>
          </g>
        )}
        {eventos.map((e, i) => (
          <motion.circle
            key={e.id}
            cx={x(isoDeLima(new Date(e.fechaInicio)))}
            cy={EJE}
            r={e.participo ? 7 : 5}
            strokeWidth="2"
            className={e.participo ? 'fill-apoyo stroke-apoyo' : 'fill-superficie stroke-tinta/60'}
            initial={{ scale: 0 }}
            whileInView={{ scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1], delay: 0.1 + i * 0.04 }}
          />
        ))}
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-tinta/65">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-full bg-apoyo" /> Fuiste con permiso
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-full border-2 border-tinta/60" /> En la
          cartelera
        </span>
      </figcaption>
      <ul className="sr-only">
        {eventos.map((e) => (
          <li key={e.id}>
            <Link to={`/eventos/${e.id}`}>
              {e.titulo}, {fechaCorta(e.fechaInicio)}
              {e.participo ? ', fuiste con permiso' : ''}
            </Link>
          </li>
        ))}
      </ul>
    </figure>
  );
}
