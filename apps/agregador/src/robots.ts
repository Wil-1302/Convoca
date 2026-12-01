/**
 * Interprete minimo de robots.txt (RFC 9309): grupos por User-agent, Allow/Disallow con
 * comodines * y $, gana la regla mas larga y, a igual largo, Allow. Crawl-delay no es
 * parte del RFC pero se respeta si existe.
 */
export interface ReglasRobots {
  permite(ruta: string): boolean;
  /** Pausa pedida entre peticiones, en ms; null si no la pide. */
  crawlDelayMs: number | null;
}

interface Regla {
  permitir: boolean;
  patron: string;
  regex: RegExp;
}

interface Grupo {
  agentes: string[];
  reglas: Regla[];
  crawlDelay: number | null;
}

export const PERMITIR_TODO: ReglasRobots = { permite: () => true, crawlDelayMs: null };
export const BLOQUEAR_TODO: ReglasRobots = { permite: () => false, crawlDelayMs: null };

function aRegex(patron: string): RegExp {
  const anclado = patron.endsWith('$');
  const cuerpo = (anclado ? patron.slice(0, -1) : patron)
    .split('*')
    .map((parte) => parte.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${cuerpo}${anclado ? '$' : ''}`);
}

function leerGrupos(texto: string): Grupo[] {
  const grupos: Grupo[] = [];
  let actual: Grupo | undefined;
  let ultimoFueAgente = false;

  for (const lineaCruda of texto.split(/\r?\n/)) {
    const linea = lineaCruda.replace(/#.*/, '').trim();
    const separador = linea.indexOf(':');
    if (separador <= 0) continue;
    const campo = linea.slice(0, separador).trim().toLowerCase();
    const valor = linea.slice(separador + 1).trim();

    if (campo === 'user-agent') {
      if (!actual || !ultimoFueAgente) {
        actual = { agentes: [], reglas: [], crawlDelay: null };
        grupos.push(actual);
      }
      actual.agentes.push(valor.toLowerCase());
      ultimoFueAgente = true;
      continue;
    }
    ultimoFueAgente = false;
    if (!actual) continue;

    if ((campo === 'allow' || campo === 'disallow') && valor !== '') {
      actual.reglas.push({ permitir: campo === 'allow', patron: valor, regex: aRegex(valor) });
    } else if (campo === 'crawl-delay') {
      const segundos = Number(valor);
      if (Number.isFinite(segundos) && segundos >= 0) actual.crawlDelay = segundos;
    }
  }
  return grupos;
}

export function interpretarRobots(texto: string, agente: string): ReglasRobots {
  const grupos = leerGrupos(texto);
  const propio = agente.toLowerCase();
  let aplicables = grupos.filter((g) => g.agentes.includes(propio));
  if (aplicables.length === 0) aplicables = grupos.filter((g) => g.agentes.includes('*'));

  const reglas = aplicables.flatMap((g) => g.reglas);
  const delays = aplicables.map((g) => g.crawlDelay).filter((d): d is number => d !== null);

  return {
    crawlDelayMs: delays.length > 0 ? Math.max(...delays) * 1000 : null,
    permite(ruta) {
      let mejor: Regla | undefined;
      for (const regla of reglas) {
        if (!regla.regex.test(ruta)) continue;
        if (
          !mejor ||
          regla.patron.length > mejor.patron.length ||
          (regla.patron.length === mejor.patron.length && regla.permitir)
        ) {
          mejor = regla;
        }
      }
      return mejor?.permitir ?? true;
    },
  };
}
