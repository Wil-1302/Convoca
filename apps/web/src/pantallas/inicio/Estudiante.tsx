import {
  INSIGNIAS,
  type Insignia,
  type TableroEstudiante as Datos,
  type TramiteTablero,
} from '@convoca/compartido';
import { ChevronRight, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BotonEnlace } from '../../ui/Boton';
import { EstadoChip } from '../../ui/EstadoChip';
import { Aparece } from '../../ui/mando/Aparece';
import { CifraMenor, DatoPrincipal } from '../../ui/mando/DatoPrincipal';
import { LineaTemporal } from '../../ui/mando/LineaTemporal';
import { MiniLinea } from '../../ui/mando/MiniLinea';
import { Pieza } from '../../ui/mando/Pieza';
import { PiezaRanking } from '../../ui/mando/Ranking';
import { Vacio } from '../../ui/Vacio';
import { cx } from '../../ui/cx';
import { fechaCorta, haceCuanto } from '../../utils/formato';
import { AvisoSinPeriodo, PiezaCierres, Rejilla } from './comunes';

function Tramite({ t }: { t: TramiteTablero }) {
  return (
    <Link
      to={`/tramites/${t.id}`}
      className="group flex flex-col gap-2 rounded-control border border-borde px-3 py-2.5 transition-[border-color] duration-150 hover:border-borde-fuerte"
    >
      <span className="flex items-start gap-2">
        <span className="line-clamp-2 flex-1 text-[14px] leading-snug font-medium">
          {t.evento ?? t.tipo}
        </span>
        <ChevronRight
          aria-hidden
          className="mt-0.5 size-4 shrink-0 text-texto-3 group-hover:text-texto"
        />
      </span>
      <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span className="flex items-center gap-3">
          <MiniLinea pasos={t.pasos} />
          <span className="text-[11px] text-texto-2">{haceCuanto(t.actualizadaEn)}</span>
        </span>
        <EstadoChip estado={t.estado} />
      </span>
    </Link>
  );
}

/** Insignia como sello circular (el motivo de la constancia): entero si la tienes. */
function Sello({ insignia }: { insignia: Insignia }) {
  const { nombre, descripcion } = INSIGNIAS[insignia.clave];
  const tiene = insignia.obtenidaEn !== null;
  const radio = 26;
  const circunferencia = 2 * Math.PI * radio;
  return (
    <li className="flex flex-col items-center gap-2 text-center" title={descripcion}>
      <svg viewBox="0 0 64 64" aria-hidden className="size-16">
        <circle
          cx="32"
          cy="32"
          r="30"
          fill="none"
          strokeWidth="1.5"
          strokeDasharray={tiene ? undefined : '3 4'}
          className={tiene ? 'stroke-apoyo' : 'stroke-texto/30'}
        />
        <circle cx="32" cy="32" r={radio} fill="none" strokeWidth="3" className="stroke-texto/10" />
        <circle
          cx="32"
          cy="32"
          r={radio}
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={circunferencia}
          strokeDashoffset={circunferencia * (1 - insignia.avance / insignia.meta)}
          transform="rotate(-90 32 32)"
          className={tiene ? 'stroke-apoyo' : 'stroke-texto/50'}
        />
        {tiene ? (
          <path
            d="M23 32.5l6 6 12-13"
            fill="none"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-apoyo"
          />
        ) : (
          <text x="32" y="37" textAnchor="middle" className="fill-texto/70 font-cifra text-[13px]">
            {insignia.avance}/{insignia.meta}
          </text>
        )}
      </svg>
      <span className={cx('text-[13px] leading-tight', tiene ? 'font-semibold' : 'text-texto-2')}>
        {nombre}
      </span>
      <span className="text-[11px] text-texto-2">
        {tiene && insignia.obtenidaEn ? fechaCorta(insignia.obtenidaEn) : 'Por lograr'}
      </span>
      <span className="sr-only">{descripcion}</span>
    </li>
  );
}

/** "Tu temporada": lo que el estudiante necesita ver al entrar. */
export function TableroEstudiante({ datos }: { datos: Datos }) {
  const enCurso = datos.tramites.filter((t) => t.estado !== 'BORRADOR').length;
  const nuevo = (
    <BotonEnlace to="/tramites/nuevo" variante="principal" icono={Plus}>
      Nuevo trámite
    </BotonEnlace>
  );

  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      {!datos.semestre && <AvisoSinPeriodo puedeCargar={false} />}
      <Aparece>
        <DatoPrincipal
          etiqueta={`Eventos con permiso · ${datos.semestre?.codigo ?? 'sin periodo'}`}
          valor={datos.participaciones}
          unidad={datos.participaciones === 1 ? 'evento' : 'eventos'}
          frase={
            datos.participaciones === 0
              ? 'Todavía no vas a ningún evento con permiso este semestre. Mira los cierres de abajo.'
              : 'Fuiste (o vas) con permiso aprobado. Cada uno cuenta para tus insignias y tu promoción.'
          }
          lateral={
            <>
              <CifraMenor etiqueta="trámites en marcha">{enCurso}</CifraMenor>
              {nuevo}
            </>
          }
        />
      </Aparece>

      <Rejilla>
        <Aparece orden={1}>
          <PiezaCierres cierres={datos.cierres} />
        </Aparece>
        <Aparece orden={2}>
          <Pieza
            id="pieza-tramites"
            etiqueta="Tus trámites"
            enlace={{ a: '/tramites', texto: 'Ver todos' }}
          >
            {datos.tramites.length === 0 ? (
              <Vacio
                ilustracion="tramites"
                titulo="No tienes trámites abiertos"
                className="border-borde py-6"
              >
                Cuando pidas un permiso, aquí verás en qué paso va.
              </Vacio>
            ) : (
              <ul className="flex flex-col gap-2">
                {datos.tramites.map((t) => (
                  <li key={t.id}>
                    <Tramite t={t} />
                  </li>
                ))}
              </ul>
            )}
          </Pieza>
        </Aparece>
        <Aparece className="md:col-span-2">
          <Pieza
            id="pieza-semestre"
            etiqueta={
              datos.semestre
                ? `Eventos del semestre ${datos.semestre.codigo}`
                : 'Eventos del semestre'
            }
            enlace={{ a: '/cartelera', texto: 'Ir a la cartelera' }}
          >
            {!datos.semestre || datos.eventos.length === 0 ? (
              <Vacio
                ilustracion="calendario"
                titulo="Este semestre aún no tiene eventos"
                className="border-borde py-6"
                accion={<BotonEnlace to="/eventos/nuevo">Publicar un evento</BotonEnlace>}
              >
                Si conoces una convocatoria, publícala para que dirección la verifique.
              </Vacio>
            ) : (
              <LineaTemporal semestre={datos.semestre} eventos={datos.eventos} />
            )}
          </Pieza>
        </Aparece>
        <Aparece orden={1}>
          <Pieza
            id="pieza-insignias"
            etiqueta="Insignias"
            frase="Se ganan yendo a eventos con permiso aprobado."
          >
            <ul className="grid h-full grid-cols-3 content-center gap-2">
              {datos.insignias.map((i) => (
                <Sello key={i.clave} insignia={i} />
              ))}
            </ul>
          </Pieza>
        </Aparece>
        <Aparece orden={2}>
          <PiezaRanking ranking={datos.ranking} />
        </Aparece>
      </Rejilla>
    </div>
  );
}
