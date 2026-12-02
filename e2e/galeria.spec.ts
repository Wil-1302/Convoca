import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const captura = (nombre: string) =>
  fileURLToPath(new URL(`./capturas/${nombre}.png`, import.meta.url));

/** Capturas de la galeria de componentes a 375 y 1280 px, para revisarla contra convoca-ui. */
for (const ancho of [375, 1280]) {
  test(`galeria a ${ancho} px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 900 });
    await page.goto('/ui');
    await expect(page.getByRole('heading', { name: 'Galería de componentes' })).toBeVisible();
    await page.waitForTimeout(400); // que termine la cascada
    await page.screenshot({ path: captura(`galeria-${ancho}`), fullPage: true });
  });
}
