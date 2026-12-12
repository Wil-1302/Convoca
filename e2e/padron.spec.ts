import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { pdfCuadroDeMerito } from '../apps/api/test/pdf-merito';
import { entrar } from './apoyo';
import { BUZON_E2E } from './entorno';

/**
 * Padron y cuentas, de punta a punta y a 375 px, con un padron inventado:
 *   1. El admin importa un PDF de cuadro de merito y un CSV; en la vista previa corrige un
 *      correo repetido y confirma.
 *   2. Una estudiante de ese padron crea su cuenta con el codigo que le llega por correo y
 *      entra; despues sale y vuelve a entrar con su contrasena.
 *   3. El admin la ve "Con cuenta", crea una cuenta de personal y esa persona elige su
 *      contrasena con "Olvidé mi contraseña".
 * Las capturas quedan en e2e/capturas/.
 */

const captura = (nombre: string) =>
  fileURLToPath(new URL(`./capturas/${nombre}.png`, import.meta.url));

async function sacar(pagina: Page, nombre: string): Promise<void> {
  await pagina.waitForTimeout(350);
  await pagina.screenshot({ path: captura(nombre), fullPage: true });
}

/** El ultimo codigo que llego a ese correo (la API lo anota en el buzon de la prueba). */
function codigoPara(correo: string): string {
  const lineas = readFileSync(BUZON_E2E, 'utf8').trim().split('\n');
  for (const linea of lineas.reverse()) {
    const mensaje = JSON.parse(linea) as { para: string; texto: string };
    const codigo = /Tu código es: (\d{6})/.exec(mensaje.texto)?.[1];
    if (mensaje.para === correo && codigo) return codigo;
  }
  throw new Error(`No llego ningun codigo a ${correo} (${lineas.length} correos en ${BUZON_E2E})`);
}

async function nuevaPagina(navegador: Browser): Promise<Page> {
  const contexto = await navegador.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'es-PE',
    timezoneId: 'America/Lima',
  });
  return contexto.newPage();
}

const menu = (pagina: Page, nombre: string) =>
  pagina.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: nombre });

const PDF = pdfCuadroDeMerito([
  { codigo: '2304403040', nombre: 'CONDORI HUAMAN, Rosa Elena' },
  { codigo: '2304403041', nombre: 'DE LA CRUZ SOTO, Lucía' },
  { codigo: '2404403042', nombre: 'ESPINOZA CUTIPA, Juan Pablo' },
  { codigo: '2404403043', nombre: 'ESPINOZA CRISPIN, Jorge Luis' },
]);
const CSV = Buffer.from(
  'Apellido paterno;Apellido materno;Nombres;Correo institucional;Año de ingreso\n' +
    'Ñaupari;Ríos;Iván;;2022\n',
);

test('padron: el admin importa, una estudiante se registra y entra', async ({ browser }) => {
  const admin = await nuevaPagina(browser);
  await entrar(admin, 'admin');

  await test.step('1. importa un PDF y un CSV, corrige un correo repetido y confirma', async () => {
    await menu(admin, 'Padrón').click();
    await expect(admin.getByRole('heading', { name: 'El padrón está vacío' })).toBeVisible();
    await admin.getByRole('button', { name: 'Importar archivos' }).first().click();
    const ventana = admin.getByRole('dialog', { name: 'Importar al padrón' });
    await ventana.locator('input[type=file]').setInputFiles([
      { name: 'Merito-99Z Primer Semestre.pdf', mimeType: 'application/pdf', buffer: PDF },
      { name: 'extra.csv', mimeType: 'text/csv', buffer: CSV },
    ]);
    // Abre en "Por revisar": el par de Espinoza da el mismo correo.
    await expect(ventana.getByRole('radio', { name: /Por revisar 2/ })).toBeChecked();
    await expect(ventana.getByText('Correo repetido')).toHaveCount(2);
    await sacar(admin, 'padron-01-vista-previa');

    // Su fila, no la del otro Espinoza (que lo nombra en su motivo).
    const jorge = ventana
      .getByRole('listitem')
      .filter({ has: admin.getByText('Espinoza Crispin, Jorge Luis', { exact: true }) });
    await jorge.getByRole('button', { name: 'Corregir' }).click();
    await jorge.getByLabel('Correo institucional').fill('jespinozac2@undac.edu.pe');
    await jorge.getByRole('button', { name: 'Aplicar' }).click();
    await expect(ventana.getByRole('radio', { name: /Nuevas 5/ })).toBeVisible();
    // El otro Espinoza ya no choca con nadie.
    await expect(ventana.getByRole('radio', { name: /Por revisar 0/ })).toBeVisible();
    await ventana.getByRole('radio', { name: /Todas/ }).click();
    await expect(ventana.getByText('apellido compuesto: revisa el correo')).toBeVisible();
    await ventana.getByRole('button', { name: 'Importar 5' }).click();
    await expect(admin.getByRole('status')).toContainText('Se importaron 5 estudiantes');
    await expect(admin.getByText('rcondorih@undac.edu.pe')).toBeVisible();
    await expect(admin.getByText('ldelacruzs@undac.edu.pe')).toBeVisible();
    await expect(admin.getByText('inauparir@undac.edu.pe')).toBeVisible();
    await sacar(admin, 'padron-02-lista');
  });

  const estudiante = await nuevaPagina(browser);
  await test.step('2. la estudiante crea su cuenta con el código y entra', async () => {
    await estudiante.goto('/entrar');
    await estudiante.getByRole('link', { name: 'Crea tu cuenta' }).click();
    await expect(estudiante.getByRole('heading', { name: 'Crea tu cuenta' })).toBeVisible();

    // Un correo fuera del padron: el mensaje de la escuela.
    await estudiante.getByLabel('Correo institucional').fill('nadie@undac.edu.pe');
    await estudiante.getByRole('button', { name: 'Enviarme un código' }).click();
    await expect(estudiante.getByRole('alert')).toContainText(
      'Este correo no está en el padrón de la EFPISC',
    );
    await sacar(estudiante, 'registro-01-fuera-del-padron');

    await estudiante.getByLabel('Correo institucional').fill('RCondoriH@undac.edu.pe');
    await estudiante.getByRole('button', { name: 'Enviarme un código' }).click();
    await expect(estudiante.getByText(/Te enviamos un código de 6 dígitos/)).toBeVisible();
    await estudiante.getByLabel('Código').fill(codigoPara('rcondorih@undac.edu.pe'));
    await sacar(estudiante, 'registro-02-codigo');
    await estudiante.getByRole('button', { name: 'Continuar' }).click();

    await expect(estudiante.getByText('Rosa Elena Condori Huaman')).toBeVisible();
    await estudiante.getByLabel('Contraseña', { exact: true }).fill('mi-clave-de-prueba');
    await estudiante.getByLabel('Repite la contraseña').fill('mi-clave-de-prueba');
    await estudiante.getByLabel('Ciclo que cursas').selectOption('3');
    await estudiante.getByRole('button', { name: 'Python' }).click();
    await sacar(estudiante, 'registro-03-cuenta');
    await estudiante.getByRole('button', { name: 'Crear mi cuenta' }).click();
    await expect(estudiante.getByText(/Centro de mando/)).toBeVisible();

    // Sale y vuelve a entrar con su contrasena.
    await estudiante.getByRole('button', { name: 'Salir' }).first().click();
    await expect(estudiante).toHaveURL(/\/entrar/);
    await estudiante.getByLabel('Correo').fill('rcondorih@undac.edu.pe');
    await estudiante.getByLabel('Contraseña', { exact: true }).fill('mi-clave-de-prueba');
    await estudiante.getByRole('button', { name: 'Entrar' }).click();
    await expect(estudiante.getByText(/Centro de mando/)).toBeVisible();
  });

  await test.step('3. el admin la ve con cuenta y crea una cuenta de personal', async () => {
    await admin.reload();
    const fila = admin.getByRole('listitem').filter({ hasText: 'rcondorih@undac.edu.pe' });
    await expect(fila.getByText('Con cuenta')).toBeVisible();

    await menu(admin, 'Usuarios').click();
    await admin.getByRole('button', { name: 'Crear cuenta de personal' }).click();
    const ventana = admin.getByRole('dialog', { name: 'Crear cuenta de personal' });
    await ventana.getByLabel('Correo').fill('nueva.docente@convoca.test');
    await ventana.getByLabel('Nombres').fill('Marta');
    await ventana.getByLabel('Apellidos').fill('Yauri Poma');
    await ventana.getByLabel('Rol').selectOption('DOCENTE');
    await ventana.getByRole('button', { name: 'Crear y enviar el correo' }).click();
    await expect(admin.getByRole('status')).toContainText(
      'Enviamos a nueva.docente@convoca.test un código',
    );
    const nueva = admin.getByRole('listitem').filter({ hasText: 'nueva.docente@convoca.test' });
    await nueva.getByLabel(/Agregar un rol/).selectOption('TUTOR');
    await expect(nueva.getByRole('button', { name: 'Quitar el rol Tutor' })).toBeVisible();
    await sacar(admin, 'usuarios-01-lista');
  });

  await test.step('4. la docente elige su contraseña con el código de bienvenida', async () => {
    // El correo llego al crear la cuenta: no pide otro (lo anularia), sigue con el que tiene.
    const bienvenida = codigoPara('nueva.docente@convoca.test');
    const docente = await nuevaPagina(browser);
    await docente.goto('/entrar');
    await docente.getByRole('link', { name: 'Olvidé mi contraseña' }).click();
    await docente.getByLabel('Correo institucional').fill('nueva.docente@convoca.test');
    await docente.getByRole('button', { name: 'Ya tengo un código' }).click();
    await expect(docente.getByText(/Escribe el código de 6 dígitos que te llegó/)).toBeVisible();
    await docente.getByLabel('Código').fill(bienvenida);
    await docente.getByLabel('Contraseña nueva').fill('clave-de-la-docente');
    await docente.getByLabel('Repite la contraseña').fill('clave-de-la-docente');
    await docente.getByRole('button', { name: 'Guardar la contraseña' }).click();
    await expect(docente.getByRole('heading', { name: 'Tu contraseña cambió' })).toBeVisible();
    await docente.getByRole('link', { name: 'Entrar', exact: true }).click();
    await docente.getByLabel('Correo').fill('nueva.docente@convoca.test');
    await docente.getByLabel('Contraseña', { exact: true }).fill('clave-de-la-docente');
    await docente.getByRole('button', { name: 'Entrar' }).click();
    await expect(docente.getByText(/Centro de mando/)).toBeVisible();
  });
});
