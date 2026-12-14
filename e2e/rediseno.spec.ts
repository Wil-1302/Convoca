import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, request, test, type Page } from '@playwright/test';
import { apoyoEnviado, diasDeLaHackaton, entrar, recorrer } from './apoyo';
import { CONTRASENA } from './entorno';

/** El año que viene: fechas que siempre quedan en el futuro, corra cuando corra. */
const PROXIMO = new Date().getUTCFullYear() + 1;

/**
 * Capturas de cada etapa del rediseno en docs/rediseno/<etapa>/, a 360 y 1280 px. Solo corre
 * con CAPTURAS_REDISENO=<etapa> (ver `make capturas-rediseno`), con la semilla demo para que
 * los tableros tengan datos. Cada etapa saca las pantallas que cambio.
 */
const etapa = process.env.CAPTURAS_REDISENO;
test.skip(!etapa, 'Solo con CAPTURAS_REDISENO=<etapa>');

const carpeta = fileURLToPath(new URL(`../docs/rediseno/${etapa ?? 'x'}/`, import.meta.url));
// Movil con densidad 2 (como un telefono), escritorio con densidad 1.
const ANCHOS = [
  [360, 2],
  [1280, 1],
] as const;

for (const [ancho, densidad] of ANCHOS) {
  test.describe(`a ${ancho} px`, () => {
    test.use({ deviceScaleFactor: densidad, isMobile: ancho === 360, hasTouch: ancho === 360 });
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
    titulo: `Hackatón Ríos Limpios Pasco ${PROXIMO}`,
    tipo: 'HACKATON',
    modalidad: 'PRESENCIAL',
    organizador: 'Colectivo Datos del Centro',
    descripcion: 'Dos días para construir herramientas que midan la calidad del agua de los ríos.',
    fechaInicio: `${PROXIMO}-02-12T08:00`,
    fechaFin: `${PROXIMO}-02-13T18:00`,
    inscripcionCierra: `${PROXIMO}-02-05T23:59`,
    sede: 'Auditorio de la UNDAC',
    ciudad: 'Cerro de Pasco',
  },
  revisar: ['fechaInicio', 'inscripcionCierra', 'sede'],
};

/** r2: cartelera (lista y calendario), detalle importado y propio, y el formulario. */
async function etapa2(page: Page, sacar: Sacar) {
  await entrar(page, 'estudiante');
  await page.goto('/cartelera');
  await expect(page.getByRole('link', { name: /^Cierra pronto/ })).toBeVisible();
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
    // Al observar, la API exige al menos un campo marcado: el evento.
    data: {
      accion,
      comentario,
      ...(accion === 'OBSERVAR' ? { camposObservados: ['eventoId'] } : {}),
    },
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
  await page.getByRole('button', { name: /Permiso para participar en hackatón/ }).click();
  await page.getByRole('combobox').fill('andina');
  await page.getByRole('option', { name: /Hackaton Andina/ }).click();
  await sacar('elegir-evento');
  await page.getByRole('button', { name: 'Empezar' }).click();
  await expect(page.getByText(/Paso 1 de 4/)).toBeVisible();
  const id = /\/tramites\/(\d+)/.exec(page.url())?.[1] ?? '';

  await page.getByLabel('Nombre del equipo').fill('Los Cóndores');
  await page.getByLabel('Docente responsable').selectOption({ label: 'Maria Elena Cardenas Soto' });
  const { desde, hasta } = diasDeLaHackaton();
  await page.getByLabel('Desde (salida)').fill(desde);
  await page.getByLabel('Hasta (retorno)').fill(hasta);
  await page.getByLabel('Necesitan justificación de inasistencias').selectOption({ label: 'Sí' });
  await expect(page.getByText(/^(recién|hace \d+ s)$/).filter({ visible: true })).toBeVisible();
  await sacar('paso-datos');

  const siguiente = page.getByRole('button', { name: 'Siguiente' });
  await siguiente.click();
  await expect(page.getByText(/Paso 2 de 4/)).toBeVisible();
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
  await expect(page.getByText(/Paso 3 de 4/)).toBeVisible();
  await page
    .getByLabel('Constancia de inscripción en el evento')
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
  await expect(page.getByText(/Paso 3 de 4/)).toBeVisible();
  await sacar('corregir');
  await siguiente.click();
  await page.getByRole('button', { name: 'Reenviar', exact: true }).click();
  await expect(page.getByText('Le toca revisarla ahora.')).toBeVisible();

  await decidir(page, 'tutor', id, 'APROBAR');
  await decidir(page, 'director', id, 'APROBAR');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Tu trámite está aprobado' })).toBeVisible();
  await sacar('detalle-aprobada');
}

const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj <</Type /Catalog /Pages 2 0 R>> endobj\n2 0 obj <</Type /Pages /Kids [] /Count 0>> endobj\ntrailer <</Root 1 0 R>>\n%%EOF\n',
);

/** Cambia de cuenta en la misma pagina. */
async function como(page: Page, rol: string) {
  await page.context().clearCookies();
  await entrar(page, rol);
}

/**
 * r4: bandeja y verificacion. La bandeja con pendientes (la semilla demo deja esperas de
 * todos los colores) y vacia, el detalle, observar marcando campos, aprobar un apoyo con
 * monto, los eventos por verificar, /admin/periodos y, del lado del estudiante, la
 * observada con sus campos resaltados. Cada ancho crea sus propias solicitudes.
 */
async function etapa4(page: Page, sacar: Sacar) {
  await como(page, 'director');
  const base = new URL(page.url()).origin;
  const observar = await apoyoEnviado(base, 800, PDF);
  const aprobar = await apoyoEnviado(base, 1200, PDF);

  await page.goto('/bandeja');
  await expect(page.getByRole('link', { name: new RegExp(aprobar.codigo) })).toBeVisible();
  await sacar('bandeja-pendientes');

  await page.getByRole('link', { name: new RegExp(observar.codigo) }).click();
  await expect(page.getByText('Quién pide')).toBeVisible();
  await expect(page.getByText('Clases que pierde')).toBeVisible();
  await sacar('detalle');

  await page.getByRole('button', { name: 'Observar' }).click();
  const dialogoObservar = page.getByRole('dialog', { name: /Observar/ });
  await dialogoObservar.getByLabel('Por qué necesitas el apoyo').check();
  await dialogoObservar.getByLabel('Cotización o proforma').check();
  await dialogoObservar
    .getByLabel('Comentario')
    .fill('La cotización debe estar firmada y la justificación decir para qué fecha es.');
  await sacar('observar-campos');
  await dialogoObservar.getByRole('button', { name: 'Enviar observación' }).click();
  await expect(page.getByRole('status')).toContainText(`Observaste el trámite ${observar.codigo}`);

  await page.getByRole('link', { name: new RegExp(aprobar.codigo) }).click();
  await page.getByRole('button', { name: 'Aprobar' }).click();
  const dialogoAprobar = page.getByRole('dialog', { name: /Apruebas/ });
  await dialogoAprobar.getByLabel('Monto que apruebas (S/)').fill('950');
  await dialogoAprobar.getByLabel('Comentario').fill('Se cubren los pasajes; el hospedaje no.');
  await sacar('aprobar-con-monto');
  await dialogoAprobar.getByRole('button', { name: 'Sí, aprobar' }).click();
  await expect(page.getByRole('status')).toContainText(`Aprobaste el trámite ${aprobar.codigo}`);

  await page.getByRole('tab', { name: /Eventos por verificar/ }).click();
  await expect(page.getByText('Así se verá en la cartelera').first()).toBeVisible();
  await sacar('eventos-por-verificar');

  await page.goto('/admin/periodos');
  await expect(page.getByRole('heading', { name: 'Semestres académicos' })).toBeVisible();
  await sacar('periodos');

  await como(page, 'secretaria');
  await page.goto('/bandeja');
  await expect(page.getByRole('heading', { name: 'Estás al día' })).toBeVisible();
  await sacar('bandeja-vacia');

  await como(page, 'estudiante');
  await page.goto(`/tramites/${observar.id}`);
  await expect(page.getByRole('heading', { name: /pidió correcciones/ })).toBeVisible();
  await expect(page.locator('[data-observado]')).toHaveCount(2);
  await sacar('estudiante-observada');
  await page.getByRole('button', { name: /Corregir/ }).click();
  await expect(page.locator('[data-observado]').first()).toBeVisible();
  await sacar('estudiante-corregir');
}

/** Lo que saca la etapa final, en orden: [archivo, pantalla, quien la ve]. */
const FINAL: [string, string, string][] = [];

/** Espera a que la pantalla termine de cargar (titulo y sin esqueletos). */
async function dibujada(page: Page) {
  await expect(page.locator('h1').first()).toBeVisible();
  if (new URL(page.url()).pathname !== '/ui') {
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
  }
}

/** La primera ruta de la pantalla actual que calce con el patron (un detalle de la lista). */
async function primerEnlace(page: Page, patron: RegExp): Promise<string> {
  const href = await page
    .locator('a[href]')
    .evaluateAll(
      (enlaces, fuente) =>
        enlaces.map((a) => a.getAttribute('href') ?? '').find((h) => new RegExp(fuente).test(h)),
      patron.source,
    );
  if (!href) throw new Error(`No hay enlace que calce con ${patron.source}`);
  return href;
}

/**
 * final (rediseño 5): cada pantalla de la app, con cada rol que la usa, mas los estados que
 * importan (errores del formulario, sin resultados, avisos abiertos, sin conexion, la 404).
 * Escribe docs/rediseno/final/README.md con el indice.
 */
async function etapaFinal(page: Page, sacar: Sacar) {
  const toma = async (archivo: string, pantalla: string, quien: string) => {
    await dibujada(page);
    await sacar(archivo);
    if (!FINAL.some(([a]) => a === archivo)) FINAL.push([archivo, pantalla, quien]);
  };
  const ir = async (ruta: string, archivo: string, pantalla: string, quien: string) => {
    await page.goto(ruta);
    await toma(archivo, pantalla, quien);
  };

  await ir('/entrar', '01-entrar', 'Entrar', 'Sin sesión');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText('Escribe tu correo')).toBeVisible();
  await toma('02-entrar-errores', 'Entrar, con lo que falta marcado', 'Sin sesión');
  await ir('/registro', '03-registro', 'Crear cuenta', 'Sin sesión');
  await ir('/recuperar', '04-recuperar', 'Recuperar contraseña', 'Sin sesión');
  await ir('/ui', '05-galeria', 'Galería del sistema visual', 'Todos');

  await entrar(page, 'estudiante');
  const E = 'Estudiante';
  await ir('/', '10-inicio-estudiante', 'Inicio', E);
  await ir('/cartelera', '11-cartelera', 'Cartelera', E);
  await ir('/cartelera?vista=calendario', '12-cartelera-calendario', 'Cartelera, calendario', E);
  await ir('/cartelera?q=zzzz', '13-cartelera-sin-resultados', 'Cartelera sin resultados', E);
  await page.goto('/cartelera');
  await dibujada(page);
  await ir(await primerEnlace(page, /^\/eventos\/\d+$/), '14-evento', 'Evento', E);
  await ir('/eventos/nuevo', '15-evento-nuevo', 'Publicar evento', E);
  await ir('/tramites', '16-tramites', 'Mis trámites', E);
  await ir('/tramites/nuevo', '17-tramite-nuevo', 'Nuevo trámite', E);
  await page.goto('/tramites');
  await dibujada(page);
  await ir(await primerEnlace(page, /^\/tramites\/\d+$/), '18-tramite', 'Trámite', E);
  await ir('/no-existe', '19-no-encontrada', 'Página no encontrada (404)', E);
  await page.goto('/');
  await dibujada(page);
  await page.getByRole('button', { name: /Avisos/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({
    path: `${carpeta}20-avisos-${page.viewportSize()?.width ?? 0}.jpg`,
    type: 'jpeg',
    quality: 82,
  });
  if (!FINAL.some(([a]) => a === '20-avisos')) FINAL.push(['20-avisos', 'Avisos abiertos', E]);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.context().setOffline(true);
  await expect(page.getByText('Sin conexión.')).toBeVisible();
  await page.screenshot({
    path: `${carpeta}21-sin-conexion-${page.viewportSize()?.width ?? 0}.jpg`,
    type: 'jpeg',
    quality: 82,
  });
  if (!FINAL.some(([a]) => a === '21-sin-conexion'))
    FINAL.push(['21-sin-conexion', 'Sin conexión', E]);
  await page.context().setOffline(false);

  await como(page, 'tutor');
  await ir('/', '30-inicio-firmante', 'Inicio', 'Tutor');
  await ir('/bandeja', '31-bandeja', 'Bandeja', 'Tutor');
  await ir(
    await primerEnlace(page, /^\/bandeja\/\d+$/),
    '32-bandeja-detalle',
    'Trámite por firmar',
    'Tutor',
  );

  await como(page, 'director');
  await ir('/', '40-inicio-direccion', 'Inicio', 'Dirección');
  await ir(
    '/bandeja?ver=eventos',
    '41-eventos-por-verificar',
    'Eventos por verificar',
    'Dirección',
  );
  await ir('/admin/padron', '42-padron', 'Padrón', 'Dirección');
  await ir('/admin/periodos', '43-semestres', 'Semestres', 'Dirección');

  await como(page, 'admin');
  await ir('/admin/usuarios', '50-cuentas', 'Cuentas', 'Administración');

  const anchos = ANCHOS.map(([a]) => a);
  const filas = FINAL.map(
    ([archivo, pantalla, quien]) =>
      `| ${pantalla} | ${quien} | ${anchos
        .map(
          (a) =>
            `[<img src="${archivo}-${a}.jpg" width="${a === 360 ? 120 : 220}" alt="${pantalla} a ${a} px">](${archivo}-${a}.jpg)`,
        )
        .join(' | ')} |`,
  );
  writeFileSync(
    `${carpeta}README.md`,
    [
      '# Rediseño 5: capturas finales',
      '',
      'Cada pantalla de Convoca a 360 px (celular, densidad 2) y a 1280 px (escritorio), con la',
      'semilla demo. Las genera `make capturas-rediseno R=final` (e2e/rediseno.spec.ts).',
      '',
      `| Pantalla | Quién | ${anchos.map((a) => `${a} px`).join(' | ')} |`,
      `| --- | --- | ${anchos.map(() => '---').join(' | ')} |`,
      ...filas,
      '',
    ].join('\n'),
  );
}

const ETAPAS: Record<string, (page: Page, sacar: Sacar) => Promise<void>> = {
  r1: etapa1,
  r2: etapa2,
  r3: etapa3,
  r4: etapa4,
  final: etapaFinal,
};

function capturas(ancho: number) {
  test(`capturas a ${ancho} px`, async ({ page }) => {
    mkdirSync(carpeta, { recursive: true });
    await page.setViewportSize({ width: ancho, height: ancho === 360 ? 780 : 860 });
    const sacar = async (nombre: string) => {
      await recorrer(page);
      // Una pagina muy larga (la galeria) a densidad 2 pasa el alto maximo de un JPEG (65 535
      // px): esa se saca a 1x.
      const alto = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.screenshot({
        path: `${carpeta}${nombre}-${ancho}.jpg`,
        fullPage: true,
        type: 'jpeg',
        quality: 82,
        scale: alto * 2 > 60_000 ? 'css' : 'device',
      });
    };

    const recorrido = ETAPAS[etapa ?? ''];
    if (!recorrido) throw new Error(`No hay capturas para la etapa ${etapa ?? ''}`);
    await recorrido(page, sacar);
  });
}
