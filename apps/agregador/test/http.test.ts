import { describe, expect, it, vi } from 'vitest';
import { ErrorRobots, crearClienteHttp } from '../src/http.js';

function falsoFetch(rutas: Record<string, { status: number; cuerpo: string }>) {
  return vi.fn((entrada: string | URL | Request, _init?: RequestInit) => {
    const url = entrada instanceof Request ? entrada.url : entrada.toString();
    const ruta = rutas[url];
    if (!ruta) return Promise.reject(new Error(`red no disponible: ${url}`));
    return Promise.resolve(new Response(ruta.cuerpo, { status: ruta.status }));
  });
}

/** Reloj falso: dormir avanza el tiempo en vez de esperar. */
function reloj() {
  let t = 1_000_000;
  const esperas: number[] = [];
  return {
    esperas,
    ahora: () => t,
    dormir: (ms: number) => {
      esperas.push(ms);
      t += ms;
      return Promise.resolve();
    },
  };
}

describe('crearClienteHttp', () => {
  it('se identifica con un User-Agent que lleva el correo de contacto', async () => {
    const fetch = falsoFetch({
      'https://ej.org/robots.txt': { status: 404, cuerpo: '' },
      'https://ej.org/a.json': { status: 200, cuerpo: '{"ok":true}' },
    });
    const { ahora, dormir } = reloj();
    const http = crearClienteHttp({ contacto: 'eventos@undac.edu.pe', fetch, ahora, dormir });

    expect(await http.obtenerJson('https://ej.org/a.json')).toEqual({ ok: true });
    const cabeceras = fetch.mock.calls[1]?.[1]?.headers as Record<string, string>;
    expect(cabeceras['User-Agent']).toBe('ConvocaAgregador/0.1 (+mailto:eventos@undac.edu.pe)');
  });

  it('sin correo de contacto en el panel, el User-Agent va solo con el nombre', async () => {
    const fetch = falsoFetch({
      'https://ej.org/robots.txt': { status: 404, cuerpo: '' },
      'https://ej.org/a.json': { status: 200, cuerpo: '{}' },
    });
    const { ahora, dormir } = reloj();
    const http = crearClienteHttp({ contacto: null, fetch, ahora, dormir });
    await http.obtenerJson('https://ej.org/a.json');
    const cabeceras = fetch.mock.calls[1]?.[1]?.headers as Record<string, string>;
    expect(cabeceras['User-Agent']).toBe('ConvocaAgregador/0.1');
  });

  it('no pide lo que robots.txt prohibe, y lo consulta una sola vez por sitio', async () => {
    const fetch = falsoFetch({
      'https://ej.org/robots.txt': { status: 200, cuerpo: 'User-agent: *\nDisallow: /api/' },
      'https://ej.org/ok.json': { status: 200, cuerpo: '1' },
    });
    const { ahora, dormir } = reloj();
    const http = crearClienteHttp({ contacto: 'a@b.pe', fetch, ahora, dormir });

    await expect(http.obtenerJson('https://ej.org/api/x')).rejects.toBeInstanceOf(ErrorRobots);
    await http.obtenerJson('https://ej.org/ok.json');
    const urls = fetch.mock.calls.map(([entrada]) =>
      entrada instanceof Request ? entrada.url : entrada.toString(),
    );
    expect(urls).toEqual(['https://ej.org/robots.txt', 'https://ej.org/ok.json']);
  });

  it('si robots.txt da 5xx o no responde, no pide nada mas a ese sitio', async () => {
    const fetch = falsoFetch({ 'https://caido.org/robots.txt': { status: 503, cuerpo: '' } });
    const { ahora, dormir } = reloj();
    const http = crearClienteHttp({ contacto: 'a@b.pe', fetch, ahora, dormir });
    await expect(http.obtenerJson('https://caido.org/x')).rejects.toBeInstanceOf(ErrorRobots);
    await expect(http.obtenerJson('https://sinred.org/x')).rejects.toBeInstanceOf(ErrorRobots);
  });

  it('espacia las peticiones al mismo sitio (y respeta un Crawl-delay mayor)', async () => {
    const fetch = falsoFetch({
      'https://ej.org/robots.txt': { status: 200, cuerpo: 'User-agent: *\nCrawl-delay: 5' },
      'https://ej.org/1': { status: 200, cuerpo: '1' },
      'https://ej.org/2': { status: 200, cuerpo: '2' },
    });
    const r = reloj();
    const http = crearClienteHttp({ contacto: 'a@b.pe', intervaloMs: 2000, fetch, ...r });

    await Promise.all([http.obtenerJson('https://ej.org/1'), http.obtenerJson('https://ej.org/2')]);
    // El Crawl-delay (5 s) supera al intervalo (2 s) y rige desde la peticion de
    // robots.txt: robots -> /1 y /1 -> /2.
    expect(r.esperas).toEqual([5000, 5000]);
  });

  it('un status de error se convierte en excepcion', async () => {
    const fetch = falsoFetch({
      'https://ej.org/robots.txt': { status: 404, cuerpo: '' },
      'https://ej.org/x': { status: 500, cuerpo: '' },
    });
    const { ahora, dormir } = reloj();
    const http = crearClienteHttp({ contacto: 'a@b.pe', fetch, ahora, dormir });
    await expect(http.obtenerJson('https://ej.org/x')).rejects.toThrow('HTTP 500');
  });
});
