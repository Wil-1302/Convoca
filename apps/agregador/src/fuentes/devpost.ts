/**
 * Devpost (https://devpost.com): hackatones de todo el mundo.
 *
 * Usa el JSON que alimenta su buscador, /api/hackathons. No es una API documentada:
 * si cambia, todo lo que hay que tocar esta en este archivo. robots.txt lo permite.
 *
 * Se importan los hackatones que se pueden hacer desde Cerro de Pasco: en linea
 * (incluidos los hibridos "Lugar + Online") o presenciales en Peru. Se omiten los
 * que son solo por invitacion.
 */
import { z } from 'zod';
import type { FabricaFuente } from '../corrida.js';
import type { ClienteHttp } from '../http.js';
import type { EventoCrudo, Fuente } from '../tipos.js';

export const CODIGO = 'devpost';
const BASE = 'https://devpost.com/api/hackathons';

const configSchema = z.object({
  estados: z.array(z.enum(['upcoming', 'open'])).default(['upcoming', 'open']),
  maxPaginas: z.number().int().min(1).max(50).default(15),
});

const hackathonSchema = z.object({
  id: z.number(),
  title: z.string(),
  url: z.string(),
  displayed_location: z.object({ location: z.string() }),
  submission_period_dates: z.string(),
  thumbnail_url: z.string().nullish(),
  themes: z.array(z.object({ name: z.string() })).default([]),
  prize_amount: z.string().nullish(),
  organization_name: z.string().nullish(),
  invite_only: z.boolean().default(false),
});

const respuestaSchema = z.object({
  hackathons: z.array(hackathonSchema),
  meta: z.object({ total_count: z.number(), per_page: z.number() }),
});

type Hackathon = z.infer<typeof hackathonSchema>;

// --- Fechas ------------------------------------------------------------------

const MESES: Record<string, number> = {
  Jan: 1,
  Feb: 2,
  Mar: 3,
  Apr: 4,
  May: 5,
  Jun: 6,
  Jul: 7,
  Aug: 8,
  Sep: 9,
  Oct: 10,
  Nov: 11,
  Dec: 12,
};

// "Dec 19, 2026 - Jan 18, 2027" | "Jan 25 - Feb 11, 2027" | "Feb 02 - 04, 2027" | "Dec 31, 2026"
const PERIODO =
  /^([A-Z][a-z]{2}) (\d{1,2})(?:, (\d{4}))?(?:\s*-\s*(?:([A-Z][a-z]{2}) )?(\d{1,2}), (\d{4}))?$/;

const dia = (anio: number, mes: number, d: number): string =>
  `${anio}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** Periodo de envio de Devpost a dias "YYYY-MM-DD"; null si el formato no se reconoce. */
export function parsearPeriodo(texto: string): { inicio: string; fin: string } | null {
  const m = PERIODO.exec(texto.trim());
  if (!m) return null;
  const [, mes1, d1, anio1, mes2, d2, anio2] = m;
  const mesInicio = mes1 ? MESES[mes1] : undefined;
  if (!mesInicio || !d1) return null;

  if (!d2 || !anio2) {
    // Un solo dia: "Dec 31, 2026"
    if (!anio1) return null;
    const unico = dia(Number(anio1), mesInicio, Number(d1));
    return { inicio: unico, fin: unico };
  }

  const mesFin = mes2 ? MESES[mes2] : mesInicio;
  if (!mesFin) return null;
  const anioFin = Number(anio2);
  // Sin anio de inicio, es el del fin, salvo que el periodo cruce el anio nuevo.
  const anioInicio = anio1 ? Number(anio1) : mesInicio > mesFin ? anioFin - 1 : anioFin;
  return { inicio: dia(anioInicio, mesInicio, Number(d1)), fin: dia(anioFin, mesFin, Number(d2)) };
}

// --- Contenido -----------------------------------------------------------------

/** Temas de Devpost que tienen sentido como etiqueta en Convoca; el resto se omite. */
const TEMAS: Record<string, string> = {
  'Machine Learning/AI': 'inteligencia artificial',
  Web: 'desarrollo web',
  Mobile: 'desarrollo movil',
  'Social Good': 'impacto social',
  Education: 'educacion',
  Design: 'diseno',
  Health: 'salud',
  IoT: 'internet de las cosas',
  'AR/VR': 'realidad virtual',
  Databases: 'bases de datos',
  Cybersecurity: 'ciberseguridad',
  DevOps: 'devops',
  Fintech: 'fintech',
  Gaming: 'videojuegos',
  'Low/No Code': 'low code',
  Quantum: 'computacion cuantica',
  'Beginner Friendly': 'para principiantes',
};

const EN_PERU = /per[uú]|lima\b/i;
const SUFIJO_ONLINE = /\s*\+\s*online$/i;

function lugarDe(ubicacion: string): { online: boolean; lugar: string | null } {
  const limpia = ubicacion.trim();
  if (/^online$/i.test(limpia)) return { online: true, lugar: null };
  if (SUFIJO_ONLINE.test(limpia)) return { online: true, lugar: limpia.replace(SUFIJO_ONLINE, '') };
  return { online: false, lugar: limpia || null };
}

/** "$<span data-currency-value>147,105</span>" -> "$147,105 en premios" (null si es 0). */
function premioDe(html: string | null | undefined): string | null {
  const textoPlano = html?.replace(/<[^>]*>/g, '').trim();
  if (!textoPlano || /^\D*0$/.test(textoPlano)) return null;
  return `${textoPlano} en premios`;
}

function aCrudo(h: Hackathon): EventoCrudo {
  const { online, lugar } = lugarDe(h.displayed_location.location);
  const periodo = parsearPeriodo(h.submission_period_dates);
  const temas = h.themes.map((t) => t.name);
  const organizador = h.organization_name?.trim() || null;

  const descripcion = [
    `Hackaton ${online ? (lugar ? 'hibrido' : 'en linea') : 'presencial'} publicado en Devpost` +
      (organizador ? ` por ${organizador}.` : '.'),
    temas.length > 0 ? `Temas: ${temas.join(', ')}.` : '',
    'Bases, premios e inscripcion en el sitio oficial.',
  ]
    .filter(Boolean)
    .join(' ');

  return {
    ref: String(h.id),
    titulo: h.title,
    tipo: 'HACKATON',
    descripcion,
    organizador,
    url: h.url,
    imagenUrl: h.thumbnail_url ?? null,
    // Si el formato no se reconoce, se pasa tal cual y normalizar lo rechaza: cuenta
    // como error de ese evento, no de toda la fuente.
    inicio: periodo?.inicio ?? h.submission_period_dates,
    fin: periodo?.fin ?? null,
    cierreInscripcion: null,
    online,
    lugar,
    pais: !online && lugar && EN_PERU.test(lugar) ? 'Peru' : null,
    costo: 0,
    moneda: 'USD',
    premio: premioDe(h.prize_amount),
    etiquetas: temas.flatMap((t) => (TEMAS[t] ? [TEMAS[t]] : [])),
  };
}

const esAlcanzable = (h: Hackathon): boolean => {
  const { online, lugar } = lugarDe(h.displayed_location.location);
  return online || (lugar !== null && EN_PERU.test(lugar));
};

export const crearFuenteDevpost: FabricaFuente = (http: ClienteHttp, config: unknown): Fuente => {
  const { estados, maxPaginas } = configSchema.parse(config ?? {});
  return {
    codigo: CODIGO,
    nombre: 'Devpost',
    async obtener() {
      const hackatones: Hackathon[] = [];
      for (const estado of estados) {
        for (let pagina = 1; pagina <= maxPaginas; pagina++) {
          const datos = respuestaSchema.parse(
            await http.obtenerJson(`${BASE}?status[]=${estado}&page=${pagina}`),
          );
          hackatones.push(...datos.hackathons);
          const vistos = pagina * datos.meta.per_page;
          if (datos.hackathons.length === 0 || vistos >= datos.meta.total_count) break;
        }
      }
      return hackatones.filter((h) => !h.invite_only && esAlcanzable(h)).map(aCrudo);
    },
  };
};
