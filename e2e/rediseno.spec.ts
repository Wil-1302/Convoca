import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { entrar, recorrer } from './apoyo';

/**
 * Capturas de cada etapa del rediseno en docs/rediseno/<etapa>/, a 375 y 1280 px. Solo corre
 * con CAPTURAS_REDISENO=<etapa> (ver `make capturas-rediseno`), con la semilla demo para que
 * los tableros tengan datos.
 */
const etapa = process.env.CAPTURAS_REDISENO;
test.skip(!etapa, 'Solo con CAPTURAS_REDISENO=<etapa>');

const carpeta = fileURLToPath(new URL(`../docs/rediseno/${etapa ?? 'x'}/`, import.meta.url));
// Movil con densidad 2 (como un telefono), escritorio con densidad 1.
const ANCHOS = [
  [375, 2],
  [1280, 1],
] as const;

for (const [ancho, densidad] of ANCHOS) {
  test.describe(`a ${ancho} px`, () => {
    test.use({ deviceScaleFactor: densidad, isMobile: ancho === 375, hasTouch: ancho === 375 });
    capturas(ancho);
  });
}

function capturas(ancho: number) {
  test(`capturas a ${ancho} px`, async ({ page }) => {
    mkdirSync(carpeta, { recursive: true });
    await page.setViewportSize({ width: ancho, height: ancho === 375 ? 812 : 860 });
    const sacar = async (nombre: string) => {
      await recorrer(page);
      await page.screenshot({
        path: `${carpeta}${nombre}-${ancho}.jpg`,
        fullPage: true,
        type: 'jpeg',
        quality: 82,
      });
    };

    await page.goto('/ui');
    await expect(page.getByRole('heading', { name: 'Galería de componentes' })).toBeVisible();
    await sacar('galeria');

    await page.goto('/entrar');
    await expect(page.getByRole('heading', { name: 'Entra a Convoca' })).toBeVisible();
    await sacar('login');

    for (const rol of ['estudiante', 'tutor', 'director']) {
      await page.context().clearCookies();
      await entrar(page, rol);
      await expect(page.getByText('En vivo', { exact: true })).toBeVisible();
      await sacar(`inicio-${rol}`);
    }
  });
}
