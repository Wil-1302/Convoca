import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, request, test, type Page } from '@playwright/test';
import { diasDeLaHackaton, entrar, recorrer } from './apoyo';
import { CONTRASENA } from './entorno';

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

/** Firma una solicitud por la API, como lo haria quien la revisa desde su bandeja. */
async function decidir(
  page: Page,
  rol: string,
  id: string,
  accion: 'APROBAR' | 'OBSERVAR',
  comentario = '',
) {
  // Un contexto aparte: el de la pagina comparte cookies y le cambiaria la sesion.
  const api = await request.newContext({ baseURL: new URL(page.url()).origin });
  const login = await api.post('/api/auth/login', {
    data: { email: `${rol}@convoca.test`, password: CONTRASENA },
  });
  const { data } = (await login.json()) as { data: { accessToken: string } };
  const res = await api.post(`/api/solicitudes/${id}/decisiones`, {
    headers: { Authorization: `Bearer ${data.accessToken}` },
    data: { accion, comentario },
  });
  expect(res.ok(), await res.text()).toBe(true);
  await api.dispose();
}

/**
 * r3: tramites. Elegir el tipo, cada paso del formulario, la revision, Mis tramites y el
 * detalle en ENVIADA, OBSERVADA (y al corregir) y APROBADA (con el sello).
 */
async function etapa3(page: Page, sacar: Sacar) {
  await entrar(page, 'estudiante');
  await page.goto('/tramites/nuevo');
  await expect(page.getByRole('heading', { name: 'Nuevo trámite' })).toBeVisible();
  await sacar('elegir-tipo');

  // El tramite pide un evento: se busca entre todos antes de crear el borrador.
  await page.getByRole('button', { name: /Permiso para participar en hackaton/ }).click();
  await page.getByRole('combobox').fill('andina');
  await page.getByRole('option', { name: /Hackaton Andina/ }).click();
  await sacar('elegir-evento');
  await page.getByRole('button', { name: 'Empezar' }).click();
  await expect(page.getByText(/Paso 01 de 04/)).toBeVisible();
  const id = /\/tramites\/(\d+)/.exec(page.url())?.[1] ?? '';

  await page.getByLabel('Nombre del equipo').fill('Los Cóndores');
  await page.getByLabel('Docente responsable').selectOption({ label: 'Maria Elena Cardenas Soto' });
  const { desde, hasta } = diasDeLaHackaton();
  await page.getByLabel('Desde (salida)').fill(desde);
  await page.getByLabel('Hasta (retorno)').fill(hasta);
  await page.getByLabel('Necesitan justificacion de inasistencias').selectOption({ label: 'Si' });
  await expect(page.getByText(/^(recién|hace \d+ s)$/).filter({ visible: true })).toBeVisible();
  await sacar('paso-datos');

  const siguiente = page.getByRole('button', { name: 'Siguiente' });
  await siguiente.click();
  await expect(page.getByText(/Paso 02 de 04/)).toBeVisible();
  // Agrega a alguien del padron (si hay, a quien todavia no tiene cuenta) y deja otra
  // busqueda abierta.
  const buscar = page.getByLabel('Agregar a un compañero');
  await buscar.fill('ma');
  const resultados = page.getByRole('list', { name: 'Resultados' });
  await expect(resultados).toBeVisible();
  const sinCuenta = resultados.getByRole('listitem').filter({ hasText: 'Sin cuenta todavía' });
  const fila =
    (await sinCuenta.count()) > 0 ? sinCuenta.first() : resultados.getByRole('listitem').first();
  await fila.getByRole('button', { name: /^Agregar a / }).click();
  await expect(page.getByText(/^2 personas/)).toBeVisible();
  await buscar.fill('hu');
  await expect(resultados).toBeVisible();
  await sacar('paso-participantes');
  await page.getByLabel('Agregar a un compañero').fill('');

  await siguiente.click();
  await expect(page.getByText(/Paso 03 de 04/)).toBeVisible();
  await page
    .getByLabel('Constancia de inscripcion en el evento')
    .setInputFiles(fileURLToPath(new URL('../apps/web/public/og-convoca.png', import.meta.url)));
  await expect(page.getByRole('img', { name: /Vista previa de og-convoca/ })).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await sacar('paso-documentos');

  await siguiente.click();
  await expect(page.getByRole('heading', { name: 'Revisa antes de enviar' })).toBeVisible();
  await expect(page.getByText(/Se pierden \d+ clases?/)).toBeVisible();
  await sacar('revision');

  await page.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(page.getByText('Le toca revisarla ahora.')).toBeVisible();
  await sacar('detalle-enviada');

  await decidir(
    page,
    'tutor',
    id,
    'OBSERVAR',
    'Adjunten la constancia firmada por el organizador.',
  );
  await page.reload();
  await expect(page.getByRole('heading', { name: /pidió correcciones/ })).toBeVisible();
  await sacar('detalle-observada');

  await page.goto('/tramites');
  await expect(page.getByRole('region', { name: 'Te toca corregir' })).toBeVisible();
  await sacar('mis-tramites');

  await page.goto(`/tramites/${id}`);
  await page.getByRole('button', { name: /Corregir/ }).click();
  await expect(page.getByText(/Paso 03 de 04/)).toBeVisible();
  await sacar('corregir');
  await siguiente.click();
  await page.getByRole('button', { name: 'Reenviar', exact: true }).click();
  await expect(page.getByText('Le toca revisarla ahora.')).toBeVisible();

  await decidir(page, 'tutor', id, 'APROBAR');
  await decidir(page, 'director', id, 'APROBAR');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Tu solicitud está aprobada' })).toBeVisible();
  await sacar('detalle-aprobada');
}

const ETAPAS: Record<string, (page: Page, sacar: Sacar) => Promise<void>> = {
  r1: etapa1,
  r2: etapa2,
  r3: etapa3,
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
