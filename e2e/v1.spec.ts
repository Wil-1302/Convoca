import { fileURLToPath } from 'node:url';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { apoyoEnviado, apiComo, diasDeLaHackaton } from './apoyo';
import { CONTRASENA } from './entorno';

/**
 * Guion de la v1, de punta a punta y a 375 px (sirve tambien como demo):
 *   1. El estudiante entra y llega a su tablero ("Tu temporada"); va a la cartelera, la
 *      filtra, abre una hackaton, pulsa "Hacer un trámite" y elige el permiso.
 *   2. Llena el formulario por pasos (datos, participantes, documentos y revision): sale a la
 *      mitad, vuelve y el borrador sigue ahi. Adjunta la constancia, revisa y envia.
 *   3. En /tramites/:id ve el paso actual y sus clases afectadas.
 *   4. La tutora (primer paso) la ve en su bandeja y la observa marcando el campo a corregir.
 *   5. El estudiante ve el aviso, la observacion arriba con el campo marcado; «Corregir» abre
 *      el paso de ese campo, que va resaltado; corrige y reenvia.
 *   6. La cadena aprueba hasta dirección (cada decision se confirma); queda APROBADA y la
 *      linea muestra cada firma.
 *   6b. Dirección aprueba un apoyo económico fijando el monto (no puede pasar de lo pedido);
 *      decanato lo baja y el estudiante ve el monto final.
 *   7. Un estudiante publica un evento, dirección lo verifica y aparece en la cartelera.
 * Las capturas de cada paso quedan en e2e/capturas/.
 */

const captura = (nombre: string) =>
  fileURLToPath(new URL(`./capturas/${nombre}.png`, import.meta.url));

async function sacar(pagina: Page, nombre: string): Promise<void> {
  await pagina.waitForTimeout(350); // que terminen las animaciones de entrada
  await pagina.screenshot({ path: captura(nombre), fullPage: true });
}

async function entrarComo(navegador: Browser, rol: string, escritorio = false): Promise<Page> {
  const contexto = await navegador.newContext({
    viewport: escritorio ? { width: 1280, height: 860 } : { width: 375, height: 812 },
    deviceScaleFactor: escritorio ? 1 : 2,
    isMobile: !escritorio,
    hasTouch: !escritorio,
    locale: 'es-PE',
    timezoneId: 'America/Lima',
  });
  const pagina = await contexto.newPage();
  await pagina.goto('/');
  await expect(pagina).toHaveURL(/\/entrar/);
  await pagina.getByLabel('Correo').fill(`${rol}@convoca.test`);
  await pagina.getByLabel('Contraseña', { exact: true }).fill(CONTRASENA);
  await pagina.getByRole('button', { name: 'Entrar' }).click();
  // Despues de entrar se llega al Inicio: el centro de mando del rol.
  await expect(pagina.getByText(/Centro de mando/)).toBeVisible();
  return pagina;
}

/** Un destino del menu principal (abajo en el movil). */
const menu = (pagina: Page, nombre: string) =>
  pagina.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: nombre });

const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj <</Type /Catalog /Pages 2 0 R>> endobj\n2 0 obj <</Type /Pages /Kids [] /Count 0>> endobj\ntrailer <</Root 1 0 R>>\n%%EOF\n',
);

test('guion de la v1', async ({ browser }) => {
  const estudiante = await entrarComo(browser, 'estudiante');
  let codigo = '';
  let urlTramite = '';

  await test.step('1. filtra la cartelera, abre la hackatón y elige el permiso', async () => {
    await expect(estudiante.getByRole('heading', { level: 1, name: 'Tu temporada' })).toBeVisible();
    await sacar(estudiante, '00-inicio');
    await menu(estudiante, 'Cartelera').click();
    await expect(estudiante.getByRole('heading', { name: 'Cartelera' })).toBeVisible();
    await sacar(estudiante, '01a-cartelera');
    await estudiante.getByRole('radio', { name: 'Presencial' }).click();
    await estudiante.getByRole('searchbox', { name: 'Buscar eventos' }).fill('andina');
    const tarjeta = estudiante.getByRole('link', { name: /Hackaton Andina/ });
    await expect(tarjeta).toBeVisible();
    await expect(estudiante.getByRole('link', { name: /Climate Data/ })).toHaveCount(0);
    await sacar(estudiante, '01b-cartelera-filtrada');
    await tarjeta.click();
    await expect(estudiante.getByRole('heading', { level: 1 })).toContainText('Hackaton Andina');
    await sacar(estudiante, '01c-evento');
    // Los tramites que se piden desde el evento vienen de la API (tipos_tramite.tipos_evento).
    await estudiante.getByRole('button', { name: 'Hacer un trámite' }).click();
    await expect(estudiante.getByRole('link', { name: /Apoyo economico/ })).toBeVisible();
    await expect(estudiante.getByRole('link', { name: /congreso/i })).toHaveCount(0);
    await sacar(estudiante, '01d-tramites-del-evento');
    await estudiante
      .getByRole('link', { name: /Permiso para participar en hackaton o concurso/ })
      .click();
    await expect(estudiante).toHaveURL(/\/tramites\/\d+$/);
    urlTramite = estudiante.url();
  });

  await test.step('2. llena por pasos, sale, vuelve: el borrador sigue ahí; adjunta y envía', async () => {
    // Paso 01, Datos: el evento ya viene puesto desde la ficha.
    await expect(estudiante.getByText(/Paso 1 de 4/)).toBeVisible();
    await expect(estudiante.getByText('Hackaton Andina', { exact: false }).first()).toBeVisible();
    await estudiante.getByLabel('Nombre del equipo').fill('Los Cóndores');
    await estudiante.getByLabel('Nombre del equipo').blur();
    await estudiante
      .getByLabel('Docente responsable')
      .selectOption({ label: 'Maria Elena Cardenas Soto' });
    const { desde, hasta } = diasDeLaHackaton();
    await estudiante.getByLabel('Desde (salida)').fill(desde);
    await estudiante.getByLabel('Hasta (retorno)').fill(hasta);
    // Cuatro campos guardados y el guardado automatico a la vista.
    await expect(
      estudiante.getByText('Guardado', { exact: true }).filter({ visible: true }),
    ).toHaveCount(5);
    await expect(
      estudiante.getByText(/^(recién|hace \d+ s)$/).filter({ visible: true }),
    ).toBeVisible();
    await sacar(estudiante, '02a-borrador-a-medias');

    await menu(estudiante, 'Mis trámites').click();
    await estudiante.getByRole('link', { name: /Todavía no la envías/ }).click();
    await expect(estudiante).toHaveURL(urlTramite);
    await expect(estudiante.getByLabel('Nombre del equipo')).toHaveValue('Los Cóndores');
    await expect(estudiante.getByLabel('Hasta (retorno)')).toHaveValue(diasDeLaHackaton().hasta);
    codigo = (await estudiante.locator('main header p').first().textContent()) ?? '';
    expect(codigo).toMatch(/^HACKATON-/);

    // Siguiente valida el paso: falta un campo obligatorio.
    const siguiente = estudiante.getByRole('button', { name: 'Siguiente' });
    await siguiente.click();
    await expect(estudiante.getByText('Te falta completar un campo')).toBeVisible();
    await estudiante
      .getByLabel('Necesitan justificacion de inasistencias')
      .selectOption({ label: 'Si' });
    await siguiente.click();

    // Paso 02, Participantes: el estudiante va como quien la pide.
    await expect(estudiante.getByText(/Paso 2 de 4/)).toBeVisible();
    await expect(estudiante.getByRole('list', { name: 'Quiénes van' })).toContainText(
      'Quien la pide',
    );
    await sacar(estudiante, '02b-participantes');
    await siguiente.click();

    // Paso 03, Documentos: se sube con su avance y queda su vista previa.
    await expect(estudiante.getByText(/Paso 3 de 4/)).toBeVisible();
    await estudiante.getByLabel('Constancia de inscripcion en el evento').setInputFiles({
      name: 'constancia-los-condores.pdf',
      mimeType: 'application/pdf',
      buffer: PDF,
    });
    await expect(estudiante.getByText('constancia-los-condores.pdf')).toBeVisible();
    await expect(estudiante.getByRole('progressbar')).toHaveCount(0);
    await sacar(estudiante, '02c-documentos');
    await siguiente.click();

    // Paso 04, Revision: todo junto, con las clases que se pierden, y Enviar.
    await expect(estudiante.getByRole('heading', { name: 'Revisa antes de enviar' })).toBeVisible();
    await expect(estudiante.getByText(/Se pierden \d+ clases? de \d+ cursos?/)).toBeVisible();
    await sacar(estudiante, '02d-revision');
    await estudiante.getByRole('button', { name: 'Enviar', exact: true }).click();
    await expect(estudiante.getByText('Enviada', { exact: true }).first()).toBeVisible();
  });

  await test.step('3. ve el paso actual y las clases afectadas', async () => {
    await expect(estudiante.getByText('Le toca revisarla ahora.')).toBeVisible();
    await expect(estudiante.getByText(/Se pierden \d+ clases? de \d+ cursos?/)).toBeVisible();
    await sacar(estudiante, '03-tramite-enviado');
  });

  const tutora = await entrarComo(browser, 'tutor');
  await test.step('4. la tutora la observa marcando el campo a corregir', async () => {
    // El contador de la navegacion dice cuanto espera su firma.
    await expect(menu(tutora, 'Bandeja')).toContainText(/\d+ por firmar/);
    await menu(tutora, 'Bandeja').click();
    await sacar(tutora, '04a-bandeja-tutora');
    await tutora.getByRole('searchbox').fill(codigo);
    await tutora.getByRole('link', { name: new RegExp(codigo) }).click();
    await expect(tutora.getByText(/Se pierden/)).toBeVisible();
    await sacar(tutora, '04b-decidir');
    await tutora.getByRole('button', { name: 'Observar' }).click();
    const dialogo = tutora.getByRole('dialog', { name: /Observar/ });
    // Sin marcar ningun campo no se puede observar.
    await dialogo.getByLabel('Comentario').fill('Indiquen el reto en el que compiten.');
    await dialogo.getByRole('button', { name: 'Enviar observación' }).click();
    await expect(dialogo.getByText(/Marca al menos un campo/)).toBeVisible();
    await dialogo.getByLabel('Reto o categoria en la que compiten').check();
    await sacar(tutora, '04c-observar-campos');
    await dialogo.getByRole('button', { name: 'Enviar observación' }).click();
    await expect(tutora.getByRole('status')).toContainText(`Observaste la solicitud ${codigo}`);
  });

  await test.step('5. el estudiante ve el aviso, corrige en el paso que toca y reenvía', async () => {
    await estudiante.reload();
    const campana = estudiante.getByRole('button', { name: /Avisos: 1 sin leer/ });
    await expect(campana).toBeVisible();
    await campana.click();
    await sacar(estudiante, '05a-aviso');
    await estudiante.getByRole('button', { name: /tiene observaciones/ }).click();
    // La observacion arriba, con «Corregir».
    await expect(estudiante.getByRole('heading', { name: /pidió correcciones/ })).toBeVisible();
    await expect(
      estudiante.getByText('«Indiquen el reto en el que compiten.»').first(),
    ).toBeVisible();
    // El campo marcado, nombrado en el aviso y resaltado en lo que pidio.
    await expect(
      estudiante.getByRole('region', { name: /pidió correcciones/ }).getByRole('listitem'),
    ).toHaveText(['Reto o categoria en la que compiten']);
    await expect(estudiante.locator('[data-observado]')).toContainText('Por corregir');
    await sacar(estudiante, '05b-observada');

    // En Mis tramites sale primero y resaltada: es lo unico que depende del estudiante.
    await menu(estudiante, 'Mis trámites').click();
    await expect(estudiante.getByRole('region', { name: 'Te toca corregir' })).toContainText(
      codigo,
    );
    await estudiante.getByRole('link', { name: new RegExp(codigo) }).click();

    // «Corregir» lleva al paso del campo marcado (el reto, en Datos), resaltado.
    await estudiante.getByRole('button', { name: /Corregir/ }).click();
    await expect(estudiante).toHaveURL(/corregir=datos/);
    await expect(estudiante.getByText(/Paso 1 de 4/)).toBeVisible();
    await expect(estudiante.locator('[data-observado]')).toHaveCount(1);
    await expect(estudiante.locator('[data-observado]')).toContainText(
      'Reto o categoria en la que compiten',
    );
    await expect(estudiante.getByLabel('Docente responsable')).toHaveValue(/\d+/);
    await estudiante
      .getByLabel('Reto o categoria en la que compiten')
      .fill('Trazabilidad del mineral');
    const siguiente = estudiante.getByRole('button', { name: 'Siguiente' });
    for (const paso of ['2', '3', '4']) {
      await siguiente.click();
      await expect(estudiante.getByText(new RegExp(`Paso ${paso} de 4`))).toBeVisible();
    }
    await expect(estudiante.getByText('Trazabilidad del mineral')).toBeVisible();
    await estudiante.getByRole('button', { name: 'Reenviar', exact: true }).click();
    await expect(estudiante.getByText('Le toca revisarla ahora.')).toBeVisible();
    await expect(estudiante).not.toHaveURL(/corregir=/);
  });

  await test.step('6. la cadena aprueba hasta dirección', async () => {
    await tutora.reload(); // la bandeja ya estaba abierta: que traiga el reenvio
    await tutora.getByRole('link', { name: new RegExp(codigo) }).click();
    // Ya fue corregida: el historial muestra la observacion y el reenvio.
    await expect(tutora.getByText('El estudiante corrigió y la reenvió')).toBeVisible();
    await tutora.getByRole('button', { name: 'Aprobar' }).click();
    await tutora.getByRole('button', { name: 'Sí, aprobar' }).click();
    await expect(tutora.getByRole('status')).toContainText(`Aprobaste la solicitud ${codigo}`);

    const director = await entrarComo(browser, 'director');
    await menu(director, 'Bandeja').click();
    await director.getByRole('link', { name: new RegExp(codigo) }).click();
    await director.getByRole('button', { name: 'Aprobar' }).click();
    await director.getByRole('button', { name: 'Sí, aprobar' }).click();
    await expect(director.getByRole('status')).toContainText(`Aprobaste la solicitud ${codigo}`);

    await estudiante.goto(urlTramite);
    await expect(estudiante.getByText('Tu solicitud está aprobada')).toBeVisible();
    await expect(estudiante.getByText('Observó')).toBeVisible();
    await expect(estudiante.getByText('Aprobó')).toHaveCount(2);
    await sacar(estudiante, '06-aprobada');
    await director.context().close();
  });

  await test.step('6b. dirección aprueba un apoyo económico fijando el monto', async () => {
    const origen = new URL(estudiante.url()).origin;
    const apoyo = await apoyoEnviado(origen, 800, PDF);
    const director = await entrarComo(browser, 'director');
    await menu(director, 'Bandeja').click();
    await director.getByRole('link', { name: new RegExp(apoyo.codigo) }).click();
    await director.getByRole('button', { name: 'Aprobar' }).click();
    const dialogo = director.getByRole('dialog', { name: /Apruebas/ });
    const monto = dialogo.getByLabel('Monto que apruebas (S/)');
    // Empieza en lo pedido; no puede pasar de ahi.
    await expect(monto).toHaveValue('800.00');
    await monto.fill('900');
    await dialogo.getByRole('button', { name: 'Sí, aprobar' }).click();
    await expect(dialogo.getByText(/No puede pasar de/)).toBeVisible();
    await monto.fill('650');
    await sacar(director, '06b-aprobar-con-monto');
    await dialogo.getByRole('button', { name: 'Sí, aprobar' }).click();
    await expect(director.getByRole('status')).toContainText(
      `Aprobaste la solicitud ${apoyo.codigo}`,
    );
    await director.context().close();

    // Decanato (por la API) lo baja: el final es el de la ultima aprobacion.
    const decano = await apiComo(origen, 'decano');
    await decano.pedir('post', `/api/solicitudes/${apoyo.id}/decisiones`, {
      accion: 'APROBAR',
      montoAprobado: 600,
    });
    await decano.cerrar();
    await estudiante.goto(`/tramites/${apoyo.id}`);
    await expect(estudiante.getByText('Tu solicitud está aprobada')).toBeVisible();
    await expect(
      estudiante.getByRole('definition').filter({ hasText: /S\/\s*600\.00/ }),
    ).toBeVisible();
    await sacar(estudiante, '06c-apoyo-aprobado');
  });

  await test.step('7. un estudiante publica un evento y dirección lo verifica', async () => {
    await menu(estudiante, 'Cartelera').click();
    await estudiante.getByRole('link', { name: 'Publicar un evento' }).click();
    await estudiante.getByLabel('Nombre del evento').fill('Datatón Regional Pasco 2027');
    await estudiante.getByLabel('Tipo').selectOption({ label: 'Hackatón' });
    await estudiante.getByLabel('Modalidad').selectOption({ label: 'Presencial' });
    await estudiante.getByLabel('Quién lo organiza').fill('Gobierno Regional de Pasco');
    await estudiante
      .getByLabel('De qué se trata')
      .fill('Dos días para construir soluciones con datos abiertos de la región.');
    await estudiante.getByLabel('Empieza').fill('2027-02-12T09:00');
    await estudiante.getByLabel('Termina').fill('2027-02-13T18:00');
    await estudiante.getByLabel('Sede').fill('Auditorio de la UNDAC');
    await estudiante.getByLabel('Ciudad').fill('Cerro de Pasco');
    await sacar(estudiante, '07a-publicar-evento');
    await estudiante.getByRole('button', { name: 'Enviar a verificación' }).click();
    await expect(estudiante.getByText(/espera que dirección lo verifique/)).toBeVisible();
    // Sin imagen elegida, el formulario dibujo la portada generada y la subio como PNG: el
    // evento llega a WhatsApp con su imagen.
    const idEvento = /\/eventos\/(\d+)/.exec(estudiante.url())?.[1] ?? '';
    await expect(estudiante.locator(`img[src^="/api/eventos/${idEvento}/portada/"]`)).toBeVisible();
    await sacar(estudiante, '07b-evento-pendiente');

    const director = await entrarComo(browser, 'director');
    await menu(director, 'Bandeja').click();
    await director.getByRole('tab', { name: /Eventos por verificar/ }).click();
    await expect(director.getByRole('link', { name: /Datatón Regional Pasco/ })).toBeVisible();
    await sacar(director, '07c-por-verificar');
    const tarjeta = director.getByRole('listitem').filter({ hasText: 'Datatón Regional Pasco' });
    await tarjeta.getByRole('button', { name: 'Verificar y publicar' }).click();
    await expect(director.getByRole('link', { name: /Datatón Regional Pasco/ })).toHaveCount(0);

    await menu(estudiante, 'Cartelera').click();
    await estudiante.getByRole('searchbox', { name: 'Buscar eventos' }).fill('datatón');
    await expect(estudiante.getByRole('link', { name: /Datatón Regional Pasco/ })).toBeVisible();
    await sacar(estudiante, '07d-en-cartelera');
  });

  // No es parte del guion: las mismas pantallas a 1280 px, para revisarlas.
  await test.step('capturas de escritorio', async () => {
    const escritorio = await entrarComo(browser, 'estudiante', true);
    await sacar(escritorio, 'escritorio-inicio');
    await menu(escritorio, 'Cartelera').click();
    await sacar(escritorio, 'escritorio-cartelera');
    await escritorio.goto(urlTramite);
    await expect(escritorio.getByText('Tu solicitud está aprobada')).toBeVisible();
    await sacar(escritorio, 'escritorio-tramite');
    const directorEscritorio = await entrarComo(browser, 'director', true);
    await directorEscritorio.goto(urlTramite.replace('/tramites/', '/bandeja/'));
    await expect(directorEscritorio.getByText(/Se pierden/)).toBeVisible();
    await sacar(directorEscritorio, 'escritorio-bandeja-detalle');
  });
});
