import type { ReactNode } from 'react';
import type { Ilustracion } from './ilustraciones';

/**
 * Ilustraciones de Convoca: dibujos de linea en un lienzo de 120 x 110, con el mismo trazo
 * (2 px, puntas redondas), en tinta (`currentColor`, que pone quien la usa), detalles en
 * `texto-3` y un solo acento en `apoyo` (o `aprobado` cuando celebra, `observado` cuando algo
 * fallo). Sin rellenos de color ni degradados.
 *
 * Casi todas se apoyan en el mismo horizonte: la cordillera de Pasco a los lados, cortada
 * donde va el objeto, para que todo el juego se lea como uno solo. La cumbre con banderin,
 * el castillete minero y la antena son los motivos de Cerro de Pasco, sobrios y sin postal.
 */
export type { Ilustracion };

const trazo = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

/** La cordillera a los dos lados y el suelo bajo el objeto. */
const horizonte = (
  <g className="text-texto-3">
    <path d="M6 100h12l7-9 6 5 9-12" {...trazo} />
    <path d="M80 86l9 8 6-5 9 11h10" {...trazo} />
    <path d="M40 100h40" {...trazo} />
  </g>
);

const DIBUJOS: Record<Ilustracion, ReactNode> = {
  // Un cartel en su atril, todavia sin nada pegado.
  cartelera: (
    <>
      {horizonte}
      <rect x="38" y="20" width="44" height="52" rx="4" {...trazo} />
      <path d="M46 72v28M74 72v28" {...trazo} />
      <path d="M46 34h22M46 43h14" {...trazo} className="text-texto-3" />
      <rect x="46" y="52" width="14" height="12" rx="2" {...trazo} className="text-apoyo" />
      <circle cx="60" cy="20" r="3" {...trazo} className="text-apoyo" />
    </>
  ),
  // La lupa sobre el horizonte: no aparecio nada.
  busqueda: (
    <>
      {horizonte}
      <circle cx="56" cy="50" r="20" {...trazo} />
      <path d="M70 64l14 14" {...trazo} strokeWidth={4} />
      <path d="M48 50h16" {...trazo} className="text-apoyo" />
    </>
  ),
  // Una hoja en blanco con un mas: el primer tramite.
  tramites: (
    <>
      {horizonte}
      <path d="M44 16h24l12 12v62a4 4 0 0 1-4 4H44a4 4 0 0 1-4-4V20a4 4 0 0 1 4-4z" {...trazo} />
      <path d="M68 16v12h12" {...trazo} />
      <path d="M48 42h24M48 52h24M48 62h14" {...trazo} className="text-texto-3" />
      <circle cx="74" cy="78" r="9" {...trazo} className="text-apoyo" />
      <path d="M74 74v8M70 78h8" {...trazo} className="text-apoyo" />
    </>
  ),
  // La bandeja vacia con el visto y el sol saliendo detras del cerro.
  aldia: (
    <>
      {horizonte}
      <path d="M38 22a8 8 0 0 1 16 0" {...trazo} className="text-apoyo" />
      <path d="M46 8v4M34 14l3 3M58 14l-3 3" {...trazo} className="text-apoyo" />
      <path d="M32 66l8-26h40l8 26v26a6 6 0 0 1-6 6H38a6 6 0 0 1-6-6z" {...trazo} />
      <path d="M32 66h16l5 8h14l5-8h16" {...trazo} />
      <path d="M50 52l7 7 13-14" {...trazo} className="text-aprobado" strokeWidth={2.5} />
    </>
  ),
  // La campana quieta, con su visto: no hay nada nuevo.
  avisos: (
    <>
      {horizonte}
      <path d="M40 80V56a20 20 0 0 1 40 0v24l6 6H34z" {...trazo} />
      <path d="M53 92a7 7 0 0 0 14 0" {...trazo} />
      <path d="M60 30v6" {...trazo} />
      <circle cx="82" cy="34" r="9" {...trazo} className="text-aprobado" />
      <path d="M78 34l3 3 6-6" {...trazo} className="text-aprobado" />
    </>
  ),
  // El portapapeles del padron: filas de personas y una por llenar.
  padron: (
    <>
      {horizonte}
      <rect x="40" y="20" width="40" height="74" rx="4" {...trazo} />
      <rect x="51" y="14" width="18" height="10" rx="2" {...trazo} />
      <circle cx="49" cy="38" r="3" {...trazo} className="text-texto-3" />
      <path d="M56 38h16" {...trazo} className="text-texto-3" />
      <circle cx="49" cy="52" r="3" {...trazo} className="text-texto-3" />
      <path d="M56 52h16" {...trazo} className="text-texto-3" />
      <circle cx="49" cy="66" r="3" {...trazo} className="text-apoyo" />
      <path d="M56 66h16" {...trazo} className="text-apoyo" strokeDasharray="3 4" />
    </>
  ),
  // El calendario partido en los dos semestres; el segundo, por cargar.
  periodos: (
    <>
      {horizonte}
      <rect x="32" y="24" width="56" height="64" rx="6" {...trazo} />
      <path d="M32 40h56M46 16v14M74 16v14M60 46v36" {...trazo} />
      <path d="M38 52h16M38 62h16M38 72h10" {...trazo} className="text-texto-3" />
      <rect
        x="65"
        y="50"
        width="17"
        height="30"
        rx="3"
        {...trazo}
        className="text-apoyo"
        strokeDasharray="3 4"
      />
    </>
  ),
  // Un candado: esta pantalla es de otra area.
  acceso: (
    <>
      {horizonte}
      <path d="M48 52v-10a12 12 0 0 1 24 0v10" {...trazo} />
      <rect x="40" y="52" width="40" height="34" rx="6" {...trazo} />
      <circle cx="60" cy="66" r="4" {...trazo} className="text-apoyo" />
      <path d="M60 70v7" {...trazo} className="text-apoyo" />
    </>
  ),
  // La cumbre con su banderin: la temporada que nadie abrio todavia.
  cumbre: (
    <>
      <path d="M6 100h12l7-9 6 5" {...trazo} className="text-texto-3" />
      <path d="M98 94l6 6h10" {...trazo} className="text-texto-3" />
      <path d="M26 100l34-60 34 60z" {...trazo} />
      <path d="M48 62l6 4 6-6 6 6 6-4" {...trazo} className="text-texto-3" />
      <path d="M60 40V16" {...trazo} />
      <path d="M60 17h16l-4 6 4 6H60" {...trazo} className="text-apoyo" />
    </>
  ),
  // El calendario de siempre, sin ningun dia marcado.
  calendario: (
    <>
      {horizonte}
      <rect x="32" y="24" width="56" height="64" rx="6" {...trazo} />
      <path d="M32 40h56M46 16v14M74 16v14" {...trazo} />
      <path
        d="M40 52h8M56 52h8M72 52h8M40 64h8M56 64h8M40 76h8"
        {...trazo}
        className="text-texto-3"
      />
      <circle cx="76" cy="72" r="7" {...trazo} className="text-apoyo" />
    </>
  ),
  // Una entrada con su linea para cortar: ninguna inscripcion abierta.
  inscripciones: (
    <>
      {horizonte}
      <path
        d="M30 40h60v10a8 8 0 0 0 0 16v10H30V66a8 8 0 0 0 0-16z"
        {...trazo}
        transform="rotate(-8 60 58)"
      />
      <path
        d="M70 41v34"
        {...trazo}
        className="text-apoyo"
        strokeDasharray="3 4"
        transform="rotate(-8 60 58)"
      />
      <path
        d="M40 54h20M40 63h14"
        {...trazo}
        className="text-texto-3"
        transform="rotate(-8 60 58)"
      />
    </>
  ),
  // Dos personas y el lugar de una tercera que todavia no esta.
  personas: (
    <>
      {horizonte}
      <circle cx="48" cy="50" r="9" {...trazo} />
      <path d="M34 90a14 14 0 0 1 28 0" {...trazo} />
      <circle cx="70" cy="56" r="7" {...trazo} className="text-texto-3" />
      <path d="M60 90a10 10 0 0 1 20 0" {...trazo} className="text-texto-3" />
      <circle cx="86" cy="42" r="6" {...trazo} className="text-apoyo" strokeDasharray="3 3" />
    </>
  ),
  // La cadena de firmas corriendo de punta a punta: nada atascado.
  fluye: (
    <>
      {horizonte}
      <path d="M30 58h60" {...trazo} className="text-texto-3" />
      <circle cx="34" cy="58" r="7" {...trazo} />
      <circle cx="60" cy="58" r="7" {...trazo} />
      <circle cx="86" cy="58" r="9" {...trazo} className="text-aprobado" />
      <path d="M82 58l3 3 6-6" {...trazo} className="text-aprobado" />
      <path d="M44 53l4 5-4 5M70 53l4 5-4 5" {...trazo} className="text-apoyo" />
    </>
  ),
  // El sello de constancia: algo quedo hecho.
  sello: (
    <>
      {horizonte}
      <circle cx="60" cy="54" r="30" {...trazo} />
      <circle cx="60" cy="54" r="22" {...trazo} className="text-texto-3" strokeDasharray="2 4" />
      <path d="M48 54l8 8 16-17" {...trazo} className="text-aprobado" strokeWidth={2.5} />
    </>
  ),
  // Un poste de sendero en el cerro: por aqui no hay camino.
  sendero: (
    <>
      {horizonte}
      <path d="M60 100V22" {...trazo} />
      <path d="M60 28h22l6 6-6 6H60" {...trazo} />
      <path d="M60 48H38l-6 6 6 6h22" {...trazo} />
      <path d="M66 34h12M42 54h12" {...trazo} className="text-texto-3" />
      <circle cx="60" cy="16" r="3" {...trazo} className="text-apoyo" />
      <path d="M50 100c4-10 16-10 20 0" {...trazo} className="text-apoyo" strokeDasharray="2 4" />
    </>
  ),
  // El castillete minero de Pasco con el cable cortado: algo fallo.
  castillete: (
    <>
      {horizonte}
      <path d="M42 100l12-66h12l12 66" {...trazo} />
      <path
        d="M46 80h28M49 62h22M52 46h16M46 80l24-18M49 62l19-16"
        {...trazo}
        className="text-texto-3"
      />
      <circle cx="60" cy="26" r="8" {...trazo} />
      <path d="M60 34v12" {...trazo} />
      <path d="M60 54v8" {...trazo} className="text-observado" />
      <path d="M56 50l8-2M57 57l6-1" {...trazo} className="text-observado" />
    </>
  ),
  // La antena en el cerro, sin ondas: no hay conexion.
  senal: (
    <>
      {horizonte}
      <path d="M50 100l10-50 10 50M53 86h14M56 70h8" {...trazo} />
      <circle cx="60" cy="44" r="4" {...trazo} />
      <path
        d="M48 32a16 16 0 0 1 24 0M42 24a26 26 0 0 1 36 0"
        {...trazo}
        className="text-texto-3"
      />
      <path d="M38 18l44 32" {...trazo} className="text-observado" />
    </>
  ),
};

/** Una ilustracion del juego, decorativa (oculta a los lectores de pantalla). */
export function Dibujo({ nombre, className }: { nombre: Ilustracion; className?: string }) {
  return (
    <svg viewBox="0 0 120 110" aria-hidden focusable="false" className={className}>
      {DIBUJOS[nombre]}
    </svg>
  );
}
