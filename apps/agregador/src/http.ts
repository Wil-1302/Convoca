import { BLOQUEAR_TODO, PERMITIR_TODO, interpretarRobots, type ReglasRobots } from './robots.js';

/** Lo unico que una fuente puede hacer en la red. */
export interface ClienteHttp {
  obtenerTexto(url: string): Promise<string>;
  obtenerJson(url: string): Promise<unknown>;
}

export const AGENTE = 'ConvocaAgregador';
export const VERSION = '0.1';

export class ErrorRobots extends Error {
  constructor(url: string) {
    super(`robots.txt no permite ${url}`);
    this.name = 'ErrorRobots';
  }
}

export interface OpcionesHttp {
  /** Correo de contacto para el User-Agent (el del panel); null: sin correo. */
  contacto: string | null;
  /** Pausa minima entre dos peticiones al mismo sitio. */
  intervaloMs?: number;
  timeoutMs?: number;
  // Inyectables para las pruebas.
  fetch?: typeof fetch;
  dormir?: (ms: number) => Promise<void>;
  ahora?: () => number;
}

const dormirDeVerdad = (ms: number): Promise<void> =>
  new Promise((resolver) => setTimeout(resolver, ms));

/**
 * Cliente HTTP educado: se identifica (User-Agent, con el correo de contacto si hay), consulta y
 * respeta robots.txt de cada sitio, y espacia las peticiones a un mismo sitio
 * (intervaloMs o el Crawl-delay del sitio, el mayor). Las peticiones de un mismo
 * sitio van una detras de otra.
 */
export function crearClienteHttp(opciones: OpcionesHttp): ClienteHttp {
  const {
    contacto,
    intervaloMs = 2000,
    timeoutMs = 20_000,
    fetch: hacerFetch = fetch,
    dormir = dormirDeVerdad,
    ahora = Date.now,
  } = opciones;
  const userAgent = contacto
    ? `${AGENTE}/${VERSION} (+mailto:${contacto})`
    : `${AGENTE}/${VERSION}`;

  const ultimaPeticion = new Map<string, number>();
  const colaPorSitio = new Map<string, Promise<unknown>>();
  const robotsPorSitio = new Map<string, Promise<ReglasRobots>>();

  /** Encadena las peticiones de un sitio y respeta la pausa entre ellas. */
  function enTurno<T>(sitio: string, pausaMs: number, tarea: () => Promise<T>): Promise<T> {
    const anterior = colaPorSitio.get(sitio) ?? Promise.resolve();
    const siguiente = anterior
      .catch(() => undefined)
      .then(async () => {
        const ultima = ultimaPeticion.get(sitio);
        if (ultima !== undefined) {
          const espera = ultima + pausaMs - ahora();
          if (espera > 0) await dormir(espera);
        }
        ultimaPeticion.set(sitio, ahora());
        return tarea();
      });
    colaPorSitio.set(sitio, siguiente);
    return siguiente;
  }

  const pedir = (url: string, acepta: string): Promise<Response> =>
    hacerFetch(url, {
      headers: { 'User-Agent': userAgent, Accept: acepta },
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'follow',
    });

  function reglasDe(sitio: string): Promise<ReglasRobots> {
    let reglas = robotsPorSitio.get(sitio);
    if (!reglas) {
      reglas = enTurno(sitio, intervaloMs, async () => {
        try {
          const respuesta = await pedir(`${sitio}/robots.txt`, 'text/plain');
          if (respuesta.ok) return interpretarRobots(await respuesta.text(), AGENTE);
          // RFC 9309: un 4xx equivale a "sin restricciones"; un 5xx, a "todo prohibido".
          return respuesta.status < 500 ? PERMITIR_TODO : BLOQUEAR_TODO;
        } catch {
          return BLOQUEAR_TODO; // inalcanzable: no se arriesga
        }
      });
      robotsPorSitio.set(sitio, reglas);
    }
    return reglas;
  }

  async function obtener(url: string, acepta: string): Promise<Response> {
    const destino = new URL(url);
    const reglas = await reglasDe(destino.origin);
    if (!reglas.permite(destino.pathname + destino.search)) throw new ErrorRobots(url);

    const pausa = Math.max(intervaloMs, reglas.crawlDelayMs ?? 0);
    const respuesta = await enTurno(destino.origin, pausa, () => pedir(url, acepta));
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status} en ${url}`);
    return respuesta;
  }

  return {
    async obtenerTexto(url) {
      return (await obtener(url, 'text/*, application/xml;q=0.9, */*;q=0.5')).text();
    },
    async obtenerJson(url) {
      return (await obtener(url, 'application/json')).json() as Promise<unknown>;
    },
  };
}
