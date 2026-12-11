import { expect, test, type Page } from '@playwright/test';
import { entrar } from './apoyo';

/**
 * Fluidez con la CPU ralentizada 4x (Chrome DevTools, Emulation.setCPUThrottlingRate):
 * navegar entre pantallas y hacer scroll en el Inicio y la galeria. Mide la duracion de cada
 * cuadro con requestAnimationFrame. Solo corre con RENDIMIENTO=1 (los tiempos dependen de la
 * maquina): `make rendimiento`.
 */
test.skip(!process.env.RENDIMIENTO, 'Solo con RENDIMIENTO=1');

interface Medida {
  cuadros: number;
  p50: number;
  p95: number;
  largos: number;
}

async function medir(pagina: Page, accion: () => Promise<void>): Promise<Medida> {
  await pagina.evaluate(() => {
    const w = window as unknown as { __cuadros: number[]; __midiendo: boolean };
    w.__cuadros = [];
    w.__midiendo = true;
    let antes = performance.now();
    const tic = (t: number) => {
      w.__cuadros.push(t - antes);
      antes = t;
      if (w.__midiendo) requestAnimationFrame(tic);
    };
    requestAnimationFrame(tic);
  });
  await accion();
  const cuadros = await pagina.evaluate(() => {
    const w = window as unknown as { __cuadros: number[]; __midiendo: boolean };
    w.__midiendo = false;
    return w.__cuadros.slice(1);
  });
  const orden = [...cuadros].sort((a, b) => a - b);
  const p = (q: number) => orden[Math.min(orden.length - 1, Math.floor(orden.length * q))] ?? 0;
  return {
    cuadros: cuadros.length,
    p50: p(0.5),
    p95: p(0.95),
    largos: cuadros.filter((c) => c > 50).length,
  };
}

async function desplazar(pagina: Page) {
  await pagina.mouse.move(400, 400);
  for (let i = 0; i < 30; i++) {
    await pagina.mouse.wheel(0, 180);
    await pagina.waitForTimeout(50);
  }
  for (let i = 0; i < 30; i++) {
    await pagina.mouse.wheel(0, -180);
    await pagina.waitForTimeout(50);
  }
}

test('fluidez con la CPU 4x mas lenta', async ({ page }) => {
  await entrar(page, 'director');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  const resultados: Record<string, Medida> = {};
  resultados['scroll en el Inicio'] = await medir(page, () => desplazar(page));

  const menu = page.getByRole('navigation', { name: 'Principal' }).getByRole('link');
  resultados['navegacion entre pantallas'] = await medir(page, async () => {
    for (const destino of ['Cartelera', 'Mis trámites', 'Bandeja', 'Inicio']) {
      await menu.filter({ hasText: destino }).click();
      await page.waitForTimeout(700);
    }
  });

  await page.goto('/ui');
  await page.waitForTimeout(500);
  resultados['scroll en la galeria'] = await medir(page, () => desplazar(page));

  console.log(JSON.stringify(resultados, null, 2));
  for (const [nombre, m] of Object.entries(resultados)) {
    // 30 cuadros por segundo en el percentil 95, con la CPU 4x mas lenta.
    expect(m.p95, `${nombre}: p95 de ${m.p95.toFixed(1)} ms`).toBeLessThan(34);
  }
});
