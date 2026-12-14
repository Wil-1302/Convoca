import { expect, test } from '@playwright/test';

/**
 * La version de demostracion vista desde la web: con /api/ajustes diciendo demo, la franja
 * sale en todas las pantallas y el registro y la recuperacion quedan cerrados. La API real
 * de las e2e no es la demo: se responde /api/ajustes aqui (prod-check prueba la demo entera).
 */
const FRANJA = 'Versión de demostración · datos inventados';

test('la demo: franja en cada pantalla, y registro y recuperacion cerrados', async ({ page }) => {
  await page.route('**/api/ajustes', (ruta) => ruta.fulfill({ json: { data: { demo: true } } }));
  await page.goto('/entrar');
  await expect(page.getByText(FRANJA)).toBeVisible();

  await page.goto('/registro');
  await expect(page.getByText(FRANJA)).toBeVisible();
  await expect(page.getByText('En la demo no se crean cuentas')).toBeVisible();
  await expect(page.getByLabel(/correo/i)).toHaveCount(0);

  await page.goto('/recuperar');
  await expect(page.getByText('En la demo no se cambian contraseñas')).toBeVisible();

  await page.goto('/no-existe');
  await expect(page.getByText(FRANJA)).toBeVisible();
});

test('fuera de la demo no hay franja', async ({ page }) => {
  await page.goto('/entrar');
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
  await expect(page.getByText(FRANJA)).toHaveCount(0);
});
