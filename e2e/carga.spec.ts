import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { nuevaPagina, PERFIL_CELULAR } from './apoyo';
import { CONTRASENA } from './entorno';

/**
 * Primera carga en el celular barato (proyecto `celular-barato`, make rendimiento): la web
 * compilada y servida con gzip, sin nada en cache, con la CPU 6x mas lenta y la red Slow 3G
 * (ver PERFIL_CELULAR). Mide /entrar (lo primero que ve alguien) y /cartelera (lo primero que
 * abre un estudiante con sesion), y cuanto JavaScript baja la primera pantalla.
 *
 * El presupuesto (PRESUPUESTO) es el contrato: si una dependencia o una pantalla nueva lo pasa,
 * esta prueba falla antes de que lo note un estudiante con datos moviles.
 */

/**
 * Por que estas cifras (detalle en docs/rendimiento.md). Lo medido en la maquina de desarrollo
 * mas un margen de ~10 % para el ruido; si una cambio sube algo por encima, hay que mirarlo.
 * - JS inicial: lo que baja /entrar antes de poder escribir (el paquete principal comprimido).
 *   A 50 kB/s cada 50 kB son un segundo; medido 148 kB.
 * - /entrar: primer pintado medido en 7,8 s y lista para escribir en 8,3 s. Con 2 s de latencia,
 *   el HTML y el JS ya son 2 + 2 s de espera mas 3 s de bajada: el piso esta cerca.
 * - /cartelera de un estudiante con sesion: su primera tarjeta, medida en 15,6 s (sesion,
 *   pantalla y eventos son tres esperas de 2 s mas, en cadena).
 */
const PRESUPUESTO = {
  jsInicialKb: 160,
  entrar: { fcpMs: 8_500, listoMs: 9_200 },
  cartelera: { listoMs: 17_000 },
} as const;

interface Medida {
  /** Primer pintado con contenido (texto o imagen). */
  fcpMs: number;
  /** El elemento mas grande pintado. */
  lcpMs: number;
  /** Hasta que la pantalla se puede usar (lo decide `listo`). */
  listoMs: number;
  /** Bytes transferidos (comprimidos), por tipo. */
  kb: { js: number; css: number; fuentes: number; imagenes: number; api: number; total: number };
  peticiones: number;
  /** Cada peticion: que, cuando empezo y cuando termino (ms desde la navegacion). */
  cascada: string[];
}

async function medir(pagina: Page, ruta: string, listo: (p: Page) => Locator): Promise<Medida> {
  await pagina.goto(ruta, { waitUntil: 'commit' });
  await expect(listo(pagina)).toBeVisible();
  const listoMs = await pagina.evaluate(() => performance.now());
  // Que terminen de llegar las fuentes y las imagenes (no bloquean, pero cuentan en los kB).
  await pagina.waitForLoadState('load');
  await pagina.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map((i) =>
        i.complete ? Promise.resolve() : i.decode().catch(() => undefined),
      ),
    );
  });
  await pagina.waitForTimeout(2500);
  return pagina.evaluate((listoMs) => {
    const pintado = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0;
    const lcp = (window as unknown as { __lcp?: number }).__lcp ?? 0;
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    const recursos = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const suma = (filtro: (r: PerformanceResourceTiming) => boolean) =>
      Math.round(recursos.filter(filtro).reduce((total, r) => total + r.transferSize, 0) / 102.4) /
      10;
    const js = suma((r) => /\.js(\?|$)/.test(r.name));
    const css = suma((r) => /\.css(\?|$)/.test(r.name));
    const fuentes = suma((r) => /\.woff2(\?|$)/.test(r.name));
    const imagenes = suma((r) => /\.(webp|png|svg|jpe?g)(\?|$)/.test(r.name));
    const api = suma((r) => r.name.includes('/api/'));
    return {
      fcpMs: Math.round(pintado),
      lcpMs: Math.round(lcp),
      listoMs: Math.round(listoMs),
      kb: {
        js,
        css,
        fuentes,
        imagenes,
        api,
        total:
          Math.round((js + css + fuentes + imagenes + api + nav.transferSize / 1024) * 10) / 10,
      },
      peticiones: recursos.length + 1,
      cascada: recursos.map(
        (r) =>
          `${Math.round(r.startTime)}-${Math.round(r.responseEnd)} ${new URL(r.name).pathname.replace(/-[\w-]{8}\./, '.')}`,
      ),
    };
  }, listoMs);
}

/** El LCP solo se puede leer observandolo desde el principio: queda en window.__lcp. */
async function observarLcp(pagina: Page): Promise<void> {
  await pagina.addInitScript(() => {
    new PerformanceObserver((lista) => {
      const ultimo = lista.getEntries().at(-1);
      if (ultimo) (window as unknown as { __lcp?: number }).__lcp = ultimo.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
  });
}

async function paginaFria(navegador: Browser): Promise<Page> {
  const pagina = await nuevaPagina(navegador);
  await observarLcp(pagina);
  return pagina;
}

test('primera carga en el celular barato', async ({ browser }) => {
  test.skip(test.info().project.name !== 'celular-barato', 'Solo en el celular barato');

  const entrar = await paginaFria(browser);
  const enEntrar = await medir(entrar, '/entrar', (p) =>
    p.getByRole('button', { name: 'Entrar', exact: true }),
  );
  await entrar.context().close();

  // Un estudiante que ya entro antes: tiene la cookie de sesion, pero nada en cache.
  const cartelera = await paginaFria(browser);
  const login = await cartelera.context().request.post('/api/auth/login', {
    data: { email: 'estudiante@convoca.test', password: CONTRASENA },
  });
  expect(login.ok()).toBe(true);
  const enCartelera = await medir(cartelera, '/cartelera', (p) =>
    p.getByRole('link', { name: /Hackaton Andina/ }).first(),
  );
  // Y la segunda vez, con el JS y las fuentes ya en cache.
  const segunda = await medir(cartelera, '/cartelera', (p) =>
    p.getByRole('link', { name: /Hackaton Andina/ }).first(),
  );
  await cartelera.context().close();

  const resultado = {
    perfil: PERFIL_CELULAR,
    presupuesto: PRESUPUESTO,
    entrar: enEntrar,
    cartelera: enCartelera,
    carteleraConCache: segunda,
  };
  console.log(JSON.stringify(resultado, null, 2));
  mkdirSync(fileURLToPath(new URL('./resultados/', import.meta.url)), { recursive: true });
  writeFileSync(
    fileURLToPath(new URL('./resultados/carga.json', import.meta.url)),
    JSON.stringify(resultado, null, 2),
  );

  expect(enEntrar.kb.js, 'JS inicial de /entrar (kB comprimidos)').toBeLessThanOrEqual(
    PRESUPUESTO.jsInicialKb,
  );
  expect(enEntrar.fcpMs, 'primer pintado de /entrar').toBeLessThanOrEqual(PRESUPUESTO.entrar.fcpMs);
  expect(enEntrar.listoMs, '/entrar lista para escribir').toBeLessThanOrEqual(
    PRESUPUESTO.entrar.listoMs,
  );
  expect(enCartelera.listoMs, '/cartelera con su primera tarjeta').toBeLessThanOrEqual(
    PRESUPUESTO.cartelera.listoMs,
  );
});
