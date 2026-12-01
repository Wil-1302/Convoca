import { readFileSync } from 'node:fs';
import type { ClienteHttp } from '../src/http.js';

export function fixture(ruta: string): unknown {
  return JSON.parse(readFileSync(new URL(`fixtures/${ruta}`, import.meta.url), 'utf8')) as unknown;
}

/**
 * ClienteHttp que responde con fixtures en vez de ir a la red. Una pagina de Devpost
 * que no esta en el mapa responde vacia (fin del paginado).
 */
export function clienteDeFixtures(respuestas: Record<string, unknown>): ClienteHttp & {
  pedidas: string[];
} {
  const pedidas: string[] = [];
  return {
    pedidas,
    obtenerJson(url) {
      pedidas.push(url);
      if (url in respuestas) return Promise.resolve(respuestas[url]);
      if (url.startsWith('https://devpost.com/api/hackathons')) {
        return Promise.resolve({ hackathons: [], meta: { total_count: 0, per_page: 9 } });
      }
      return Promise.reject(new Error(`Sin fixture para ${url}`));
    },
    obtenerTexto(url) {
      pedidas.push(url);
      return Promise.reject(new Error(`Sin fixture para ${url}`));
    },
  };
}

const DEVPOST = 'https://devpost.com/api/hackathons';
export const urlDevpost = (estado: string, pagina: number): string =>
  `${DEVPOST}?status[]=${estado}&page=${pagina}`;

/** Las tres paginas reales guardadas: 8 + 7 + 9 = 24 hackatones alcanzables. */
export function respuestasDevpost(): Record<string, unknown> {
  return {
    [urlDevpost('upcoming', 1)]: fixture('devpost/upcoming-1.json'),
    [urlDevpost('upcoming', 2)]: fixture('devpost/upcoming-2.json'),
    [urlDevpost('open', 1)]: fixture('devpost/open-1.json'),
  };
}
