import { expect, type Page } from '@playwright/test';
import { CONTRASENA } from './entorno';

/** Entra con la cuenta de prueba de un rol y espera el Inicio. */
export async function entrar(pagina: Page, rol: string): Promise<void> {
  await pagina.goto('/entrar');
  await pagina.getByLabel('Correo').fill(`${rol}@convoca.test`);
  await pagina.getByLabel('Contraseña', { exact: true }).fill(CONTRASENA);
  await pagina.getByRole('button', { name: 'Entrar' }).click();
  await expect(pagina.getByText(/Centro de mando/)).toBeVisible();
}

/**
 * Baja por toda la pagina y vuelve arriba, para que todo lo que aparece al hacer scroll
 * (Aparece, Contador, el sello) ya este visible en una captura de pagina completa.
 */
export async function recorrer(pagina: Page): Promise<void> {
  const alto = await pagina.evaluate(() => document.documentElement.scrollHeight);
  const paso = (pagina.viewportSize()?.height ?? 800) * 0.6;
  for (let y = 0; y < alto; y += paso) {
    await pagina.evaluate((destino) => {
      window.scrollTo({ top: destino, behavior: 'instant' });
    }, y);
    await pagina.waitForTimeout(60);
  }
  await pagina.evaluate(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  await pagina.waitForTimeout(1000); // contadores (900 ms) y sello (520 ms)
}

/**
 * Los dias (AAAA-MM-DD, Lima) de la hackaton de la semilla: del miercoles de la semana que
 * viene (al menos 7 dias desde hoy) al viernes. La misma cuenta que fechasDeLaHackaton en
 * apps/api/prisma/seed.ts.
 */
export function diasDeLaHackaton(hoy = new Date()): { desde: string; hasta: string } {
  const enLima = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(d);
  const dia = new Date(`${enLima(hoy)}T00:00:00Z`);
  const DIA = 86_400_000;
  const miercoles = new Date(dia.getTime() + (7 + ((3 - dia.getUTCDay() + 7) % 7)) * DIA);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return { desde: iso(miercoles), hasta: iso(new Date(miercoles.getTime() + 2 * DIA)) };
}
