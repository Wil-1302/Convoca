import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { entrar, nuevaPagina } from './apoyo';
import { CONTRASENA } from './entorno';

/**
 * Accesibilidad de todas las pantallas, a 360 px (proyecto movil) y a 1280:
 *   - axe (WCAG 2.1 A y AA) sin ninguna falla seria ni critica, en cada pantalla y en los
 *     estados que abren algo encima (avisos, dialogo de decision, sin conexion);
 *   - cada pestaña con su titulo («Bandeja · Convoca»);
 *   - todo se usa con el teclado solo, y el foco siempre se ve.
 */

const GRAVES = new Set(['serious', 'critical']);
const ETIQUETAS_WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

interface Falla {
  pantalla: string;
  regla: string;
  ayuda: string;
  donde: string[];
}

/** Corre axe en lo que se ve y devuelve las fallas serias o criticas. */
async function fallasGraves(pagina: Page, pantalla: string): Promise<Falla[]> {
  const resultado = await new AxeBuilder({ page: pagina }).withTags(ETIQUETAS_WCAG).analyze();
  return resultado.violations
    .filter((v) => GRAVES.has(v.impact ?? ''))
    .map((v) => ({
      pantalla,
      regla: v.id,
      ayuda: v.help,
      donde: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
    }));
}

/** Espera a que la pantalla este dibujada (su titulo principal y sin esqueletos). */
async function lista(pagina: Page): Promise<void> {
  await expect(pagina.locator('h1').first()).toBeVisible();
  // La galeria muestra esqueletos a proposito (como muestra): ahi no se espera que se vayan.
  if (new URL(pagina.url()).pathname !== '/ui') {
    await expect(pagina.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
  }
  // Lo que entra con movimiento (pagina 260 ms, cascadas): axe mide el contraste final.
  await pagina.waitForTimeout(700);
}

/** Visita una ruta, comprueba el titulo de la pestaña y junta las fallas de axe. */
async function revisar(pagina: Page, ruta: string, titulo: string, fallas: Falla[]): Promise<void> {
  await pagina.goto(ruta);
  await lista(pagina);
  await expect(pagina, `titulo de ${ruta}`).toHaveTitle(`${titulo} · Convoca`);
  fallas.push(...(await fallasGraves(pagina, ruta)));
}

/** Sigue el primer enlace que calce y revisa la pantalla a la que lleva. */
async function revisarPrimero(
  pagina: Page,
  desde: string,
  enlace: RegExp,
  titulo: string,
  fallas: Falla[],
): Promise<string | null> {
  await pagina.goto(desde);
  await lista(pagina);
  const href = await pagina
    .locator('a[href]')
    .evaluateAll(
      (enlaces, patron) =>
        enlaces.map((a) => a.getAttribute('href') ?? '').find((h) => new RegExp(patron).test(h)) ??
        null,
      enlace.source,
    );
  if (!href) return null;
  await revisar(pagina, href, titulo, fallas);
  return href;
}

const informe = (fallas: Falla[]) =>
  fallas
    .map((f) => `${f.pantalla} · ${f.regla}: ${f.ayuda}\n    ${f.donde.join('\n    ')}`)
    .join('\n');

for (const escritorio of [false, true]) {
  const ancho = escritorio ? 1280 : 360;

  test(`axe sin fallas serias en cada pantalla, a ${ancho} px`, async ({ browser }) => {
    test.setTimeout(240_000);
    const fallas: Falla[] = [];

    // Sin sesion
    const visita = await nuevaPagina(browser, escritorio);
    await revisar(visita, '/entrar', 'Entrar', fallas);
    // Errores de formulario a la vista (los mensajes tambien tienen que leerse).
    await visita.getByRole('button', { name: 'Entrar' }).click();
    await expect(visita.getByText('Escribe tu correo')).toBeVisible();
    fallas.push(...(await fallasGraves(visita, '/entrar con errores')));
    await revisar(visita, '/registro', 'Crear cuenta', fallas);
    await revisar(visita, '/recuperar', 'Recuperar contraseña', fallas);
    await revisar(visita, '/ui', 'Galería', fallas);
    await visita.context().close();

    // Estudiante
    const estudiante = await nuevaPagina(browser, escritorio);
    await entrar(estudiante, 'estudiante');
    await revisar(estudiante, '/', 'Inicio', fallas);
    await revisar(estudiante, '/cartelera', 'Cartelera', fallas);
    await revisar(estudiante, '/cartelera?vista=calendario', 'Cartelera', fallas);
    await revisarPrimero(estudiante, '/cartelera', /^\/eventos\/\d+$/, 'Evento', fallas);
    await revisar(estudiante, '/eventos/nuevo', 'Publicar evento', fallas);
    await revisar(estudiante, '/tramites', 'Mis trámites', fallas);
    await revisar(estudiante, '/tramites/nuevo', 'Nuevo trámite', fallas);
    await revisar(estudiante, '/mi-cuenta', 'Mi cuenta', fallas);
    await revisarPrimero(estudiante, '/tramites', /^\/tramites\/\d+$/, 'Trámite', fallas);
    await revisar(estudiante, '/no-existe', 'Página no encontrada', fallas);
    // Los avisos abiertos encima de la pantalla.
    await estudiante.goto('/');
    await lista(estudiante);
    await estudiante.getByRole('button', { name: /Avisos/ }).click();
    await expect(estudiante.getByRole('dialog')).toBeVisible();
    await estudiante.waitForTimeout(500); // que termine de aparecer (opacidad): axe mide el final
    fallas.push(...(await fallasGraves(estudiante, '/ con los avisos abiertos')));
    await estudiante.keyboard.press('Escape');
    await expect(estudiante.getByRole('dialog')).toBeHidden();
    // Sin conexion: el aviso flota sin romper la pantalla.
    await estudiante.context().setOffline(true);
    await expect(estudiante.getByText('Sin conexión.')).toBeVisible();
    fallas.push(...(await fallasGraves(estudiante, '/ sin conexion')));
    await estudiante.context().setOffline(false);
    await expect(estudiante.getByText('Sin conexión.')).toBeHidden();
    await estudiante.context().close();

    // Quien firma: la bandeja, un tramite por firmar y el dialogo de decision.
    const tutor = await nuevaPagina(browser, escritorio);
    await entrar(tutor, 'tutor');
    await revisar(tutor, '/', 'Inicio', fallas);
    await revisar(tutor, '/bandeja', 'Bandeja', fallas);
    const detalle = await revisarPrimero(
      tutor,
      '/bandeja',
      /^\/bandeja\/\d+$/,
      'Trámite por firmar',
      fallas,
    );
    if (detalle) {
      await tutor.getByRole('button', { name: 'Observar' }).first().click();
      await expect(tutor.getByRole('dialog')).toBeVisible();
      fallas.push(...(await fallasGraves(tutor, `${detalle} con el dialogo abierto`)));
    }
    await tutor.context().close();

    // Direccion y administracion
    const director = await nuevaPagina(browser, escritorio);
    await entrar(director, 'director');
    await revisar(director, '/', 'Inicio', fallas);
    await revisar(director, '/bandeja?ver=eventos', 'Bandeja', fallas);
    await revisar(director, '/admin/padron', 'Padrón', fallas);
    await revisar(director, '/admin/periodos', 'Periodos', fallas);
    await director.context().close();

    const admin = await nuevaPagina(browser, escritorio);
    await entrar(admin, 'admin');
    await revisar(admin, '/admin/usuarios', 'Cuentas', fallas);
    await revisar(admin, '/admin/correo', 'Correo', fallas);
    await admin.context().close();

    expect(fallas, `Fallas serias de axe:\n${informe(fallas)}`).toEqual([]);
  });
}

test('se usa con el teclado solo y el foco siempre se ve', async ({ browser }) => {
  const pagina = await nuevaPagina(browser, true);
  await pagina.goto('/entrar');
  await lista(pagina);

  /** Tab hasta que el foco caiga en lo que calce con `selector`; falla pasadas `maximo`. */
  const tabHasta = async (selector: string, maximo = 25) => {
    for (let i = 0; i < maximo; i++) {
      await pagina.keyboard.press('Tab');
      if (await pagina.evaluate((s) => document.activeElement?.matches(s) ?? false, selector)) {
        return;
      }
    }
    throw new Error(`Con Tab el foco no llego a ${selector}`);
  };

  // Entrar solo con el teclado.
  await tabHasta('[name="email"]');
  await pagina.keyboard.type('estudiante@convoca.test');
  await tabHasta('[name="password"]');
  await pagina.keyboard.type(CONTRASENA);
  await pagina.keyboard.press('Enter');
  await expect(pagina.getByText(/Centro de mando/)).toBeVisible();
  await lista(pagina);

  // El primer Tab ofrece saltar al contenido.
  await pagina.keyboard.press('Tab');
  await expect(pagina.locator(':focus')).toHaveText('Saltar al contenido');

  // Recorre 40 paradas de Tab: cada una tiene que verse (contorno o halo del foco).
  const sinFoco: string[] = [];
  for (let i = 0; i < 40; i++) {
    const parada = await pagina.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const estilo = getComputedStyle(el);
      const visible =
        (estilo.outlineStyle !== 'none' && parseFloat(estilo.outlineWidth) > 0) ||
        estilo.boxShadow !== 'none';
      const caja = el.getBoundingClientRect();
      return {
        visible: visible && caja.width > 0 && caja.height > 0,
        quien: `${el.tagName.toLowerCase()} «${(el.getAttribute('aria-label') ?? el.textContent).trim().slice(0, 40)}»`,
      };
    });
    if (parada && !parada.visible) sinFoco.push(parada.quien);
    await pagina.keyboard.press('Tab');
  }
  expect(sinFoco, 'Paradas de Tab sin foco visible').toEqual([]);

  // A la cartelera con el teclado: el destino de la navegacion se activa con Enter.
  await tabHasta('a[href="/cartelera"]', 60);
  await pagina.keyboard.press('Enter');
  await expect(pagina).toHaveTitle('Cartelera · Convoca');
  await pagina.context().close();
});
