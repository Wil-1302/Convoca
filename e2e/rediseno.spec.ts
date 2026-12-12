import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { entrar, recorrer } from './apoyo';

/**
 * Capturas de cada etapa del rediseno en docs/rediseno/<etapa>/, a 375 y 1280 px. Solo corre
 * con CAPTURAS_REDISENO=<etapa> (ver `make capturas-rediseno`), con la semilla demo para que
 * los tableros tengan datos. Cada etapa saca las pantallas que cambio.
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

type Sacar = (nombre: string) => Promise<void>;

/** r1: galeria, login y el Inicio de cada rol. */
async function etapa1(page: Page, sacar: Sacar) {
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
}

/** Lo que una IA propondria a partir de un afiche (inventado), para ver las marcas «Revisar». */
const SUGERENCIA = {
  origen: 'un afiche',
  valores: {
    titulo: 'Hackatón Ríos Limpios Pasco 2027',
    tipo: 'HACKATON',
    modalidad: 'PRESENCIAL',
    organizador: 'Colectivo Datos del Centro',
    descripcion: 'Dos días para construir herramientas que midan la calidad del agua de los ríos.',
    fechaInicio: '2027-02-12T08:00',
    fechaFin: '2027-02-13T18:00',
    inscripcionCierra: '2027-02-05T23:59',
    sede: 'Auditorio de la UNDAC',
    ciudad: 'Cerro de Pasco',
  },
  revisar: ['fechaInicio', 'inscripcionCierra', 'sede'],
};

/** r2: cartelera (lista y calendario), detalle importado y propio, y el formulario. */
async function etapa2(page: Page, sacar: Sacar) {
  await entrar(page, 'estudiante');
  await page.goto('/cartelera');
  await expect(page.getByRole('link', { name: /^Destacado:/ })).toBeVisible();
  await sacar('cartelera-lista');

  await page.getByRole('radio', { name: 'Calendario' }).click();
  await expect(page.getByRole('heading', { level: 2, name: /\d{4}$/ })).toBeVisible();
  await sacar('cartelera-calendario');

  await page.goto('/cartelera?q=climate');
  await page
    .getByRole('link', { name: /Global Climate Data Hackathon/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1, name: /Global Climate/ })).toBeVisible();
  await sacar('evento-importado');

  await page.goto('/cartelera?q=andina');
  await page
    .getByRole('link', { name: /Hackaton Andina/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1, name: /Hackaton Andina/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Requisitos' })).toBeVisible();
  await sacar('evento-propio');

  await page.goto('/eventos/nuevo');
  await expect(page.getByRole('heading', { name: 'Publicar un evento' })).toBeVisible();
  await sacar('formulario');

  // Llenado desde afuera: la sugerencia en el estado de la navegacion (al recargar, la ruta
  // la lee de history.state).
  await page.evaluate((sugerencia) => {
    window.history.pushState({ usr: { sugerencia }, key: 'r2', idx: 1 }, '', '/eventos/nuevo');
  }, SUGERENCIA);
  await page.reload();
  await expect(page.getByText('Completamos algunos campos a partir de un afiche')).toBeVisible();
  await page
    .locator('input[type=file]')
    .setInputFiles(fileURLToPath(new URL('../apps/web/public/og-convoca.png', import.meta.url)));
  await expect(page.getByLabel('Vista previa de la portada')).toBeVisible();
  await sacar('formulario-sugerido');
}

const ETAPAS: Record<string, (page: Page, sacar: Sacar) => Promise<void>> = {
  r1: etapa1,
  r2: etapa2,
};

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

    const recorrido = ETAPAS[etapa ?? ''];
    if (!recorrido) throw new Error(`No hay capturas para la etapa ${etapa ?? ''}`);
    await recorrido(page, sacar);
  });
}
