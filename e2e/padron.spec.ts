import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { pdfCuadroDeMerito } from '../apps/api/test/pdf-merito';
import { entrar, nuevaPagina } from './apoyo';
import { BUZON_E2E } from './entorno';

/**
 * Padron y cuentas, de punta a punta y a 360 px, con un padron inventado:
 *   1. El admin importa un PDF de cuadro de merito y un CSV; en la vista previa corrige un
 *      correo repetido y confirma.
 *   2. Todavia sin correo: una estudiante pide su cuenta (sin codigo), queda pendiente y no
 *      entra; «Olvidé mi contraseña» manda a la administracion. El admin la ve con su
 *      contador en «Cuentas» y la aprueba; ella entra.
 *   3. El admin configura el correo en /admin/correo y envia la prueba: queda activo y el
 *      registro vuelve solo al codigo.
 *   4. El admin importa un docente desde un CSV sin año de ingreso; el docente crea su cuenta
 *      con el codigo (sin semestre) y entra con DOCENTE y TUTOR.
 *   5. El admin la ve "Con cuenta" y crea una cuenta de personal con una contrasena generada,
 *      que se muestra una sola vez; esa persona entra con ella y tiene que cambiarla antes de
 *      hacer cualquier otra cosa. Despues el admin le restablece la contrasena al docente:
 *      entra con la temporal y elige otra.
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

const menu = (pagina: Page, nombre: string) =>
  pagina.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: nombre });

const PDF = pdfCuadroDeMerito([
  { codigo: '2304403040', nombre: 'CONDORI HUAMAN, Rosa Elena' },
  { codigo: '2304403041', nombre: 'DE LA CRUZ SOTO, Lucía' },
  { codigo: '2404403042', nombre: 'ESPINOZA VARGAS, Juan Pablo' },
  { codigo: '2404403043', nombre: 'ESPINOZA VELIZ, Jorge Luis' },
]);
const CSV = Buffer.from(
  'Apellido paterno;Apellido materno;Nombres;Correo institucional;Año de ingreso\n' +
    'Ñaupari;Ríos;Iván;;2022\n',
);
// Un docente inventado: la plantilla sin la columna del año.
const DOCENTES = Buffer.from('Apellido paterno,Apellido materno,Nombres\nSalazar,Inga,Bruno\n');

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
      .filter({ has: admin.getByText('Espinoza Veliz, Jorge Luis', { exact: true }) });
    await jorge.getByRole('button', { name: 'Corregir' }).click();
    await jorge.getByLabel('Correo institucional').fill('jespinozav2@undac.edu.pe');
    await jorge.getByRole('button', { name: 'Aplicar' }).click();
    await expect(ventana.getByRole('radio', { name: /Nuevas 5/ })).toBeVisible();
    // El otro Espinoza ya no choca con nadie.
    await expect(ventana.getByRole('radio', { name: /Por revisar 0/ })).toBeVisible();
    await ventana.getByRole('radio', { name: /Todas/ }).click();
    await expect(ventana.getByText('apellido compuesto: revisa el correo')).toBeVisible();
    await ventana.getByRole('button', { name: 'Importar 5' }).click();
    await expect(admin.getByRole('status')).toContainText('Se importaron 5 personas');
    await expect(admin.getByText('rcondorih@undac.edu.pe')).toBeVisible();
    await expect(admin.getByText('ldelacruzs@undac.edu.pe')).toBeVisible();
    await expect(admin.getByText('inauparir@undac.edu.pe')).toBeVisible();
    await sacar(admin, 'padron-02-lista');
  });

  const estudiante = await nuevaPagina(browser);
  await test.step('2. sin correo: la estudiante pide su cuenta y el admin la aprueba', async () => {
    await estudiante.goto('/entrar');
    await estudiante.getByRole('link', { name: 'Crea tu cuenta' }).click();
    await expect(estudiante.getByRole('heading', { name: 'Crea tu cuenta' })).toBeVisible();

    // Un correo fuera del padron: el mensaje de la escuela.
    await estudiante.getByLabel('Correo institucional').fill('nadie@undac.edu.pe');
    await estudiante.getByRole('button', { name: 'Continuar' }).click();
    await expect(estudiante.getByRole('alert')).toContainText(
      'Este correo no está en el padrón de la EFPISC',
    );
    await sacar(estudiante, 'registro-01-fuera-del-padron');

    await estudiante.getByLabel('Correo institucional').fill('RCondoriH@undac.edu.pe');
    await estudiante.getByRole('button', { name: 'Continuar' }).click();
    // Sin codigo no se muestra el nombre del padron.
    await expect(estudiante.getByText(/la administración revisa tu pedido/)).toBeVisible();
    await expect(estudiante.getByText('Rosa Elena Condori Huaman')).toHaveCount(0);
    await estudiante.getByLabel('Contraseña', { exact: true }).fill('mi-clave-de-prueba');
    await estudiante.getByLabel('Repite la contraseña').fill('mi-clave-de-prueba');
    await estudiante.getByLabel('Semestre que cursas').selectOption('3');
    await estudiante.getByRole('button', { name: 'Python' }).click();
    await sacar(estudiante, 'registro-02-sin-correo');
    await estudiante.getByRole('button', { name: 'Pedir mi cuenta' }).click();
    await expect(
      estudiante.getByRole('heading', { name: 'Tu cuenta está pendiente de aprobación' }),
    ).toBeVisible();
    await sacar(estudiante, 'registro-03-pendiente');

    // Todavia no entra: lo dice.
    await estudiante.getByRole('link', { name: 'Ir a entrar', exact: true }).click();
    await estudiante.getByLabel('Correo').fill('rcondorih@undac.edu.pe');
    await estudiante.getByLabel('Contraseña', { exact: true }).fill('mi-clave-de-prueba');
    await estudiante.getByRole('button', { name: 'Entrar' }).click();
    await expect(estudiante.getByRole('alert')).toContainText(
      'Tu cuenta está pendiente de aprobación',
    );
    // Sin correo, «Olvidé mi contraseña» manda a la administracion.
    await estudiante.getByRole('link', { name: 'Olvidé mi contraseña' }).click();
    await expect(estudiante.getByText(/Pide a la administración/)).toBeVisible();

    // El admin la ve con su contador y la aprueba.
    await admin.reload();
    await expect(menu(admin, 'Cuentas')).toContainText('1');
    await menu(admin, 'Cuentas').click();
    const pendientes = admin.getByRole('list', { name: 'Cuentas pendientes de aprobación' });
    await expect(pendientes.getByText('rcondorih@undac.edu.pe')).toBeVisible();
    await sacar(admin, 'usuarios-00-pendientes');
    await pendientes.getByRole('button', { name: /Aprobar la cuenta de Rosa Elena/ }).click();
    await expect(admin.getByRole('status')).toContainText('Aprobaste la cuenta de rcondorih');
    await expect(pendientes).toHaveCount(0);

    await estudiante.goto('/entrar');
    await estudiante.getByLabel('Correo').fill('rcondorih@undac.edu.pe');
    await estudiante.getByLabel('Contraseña', { exact: true }).fill('mi-clave-de-prueba');
    await estudiante.getByRole('button', { name: 'Entrar' }).click();
    await expect(estudiante.getByText(/Centro de mando/)).toBeVisible();
  });

  await test.step('3. el admin configura el correo y la prueba lo activa', async () => {
    await admin.goto('/admin/correo');
    await expect(admin.getByRole('heading', { name: 'Correo', exact: true })).toBeVisible();
    await expect(admin.getByText('Sin configurar')).toBeVisible();
    await admin.getByRole('textbox', { name: 'Cuenta' }).fill('convoca.e2e@example.org');
    await admin.getByLabel('Contraseña de aplicación').fill('abcd efgh ijkl mnop');
    await admin.getByLabel('Remitente').fill('Convoca EFPISC <convoca.e2e@example.org>');
    await admin.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(admin.getByText('Sin probar')).toBeVisible();
    // La contrasena guardada no vuelve.
    await expect(admin.getByLabel('Contraseña de aplicación')).toHaveValue('');
    await expect(admin.getByText(/Hay una guardada/)).toBeVisible();
    await admin.getByLabel('Enviar la prueba a').fill('prueba.e2e@example.org');
    await admin.getByRole('button', { name: 'Enviar correo de prueba' }).click();
    await expect(admin.getByText(/aceptó el correo de prueba/)).toBeVisible();
    await expect(admin.getByText(/Activo/)).toBeVisible();
    await sacar(admin, 'correo-01-activo');
  });

  await test.step('4. un docente del padrón crea su cuenta con el código', async () => {
    await admin.goto('/admin/padron');
    await admin.getByRole('button', { name: 'Importar archivos' }).first().click();
    const ventana = admin.getByRole('dialog', { name: 'Importar al padrón' });
    await ventana.getByRole('radio', { name: 'Docentes' }).click();
    await ventana
      .locator('input[type=file]')
      .setInputFiles([{ name: 'docentes.csv', mimeType: 'text/csv', buffer: DOCENTES }]);
    await expect(ventana.getByText('bsalazari@undac.edu.pe')).toBeVisible();
    await ventana.getByRole('button', { name: 'Importar 1' }).click();
    await expect(admin.getByRole('status')).toContainText('Se importó 1 persona');
    await admin.getByRole('radio', { name: /Docentes 1/ }).click();
    const fila = admin.getByRole('listitem').filter({ hasText: 'bsalazari@undac.edu.pe' });
    await expect(fila.getByText('Docente', { exact: true })).toBeVisible();
    await sacar(admin, 'padron-03-docentes');

    const docente = await nuevaPagina(browser);
    await docente.goto('/registro');
    await docente.getByLabel('Correo institucional').fill('bsalazari@undac.edu.pe');
    await docente.getByRole('button', { name: 'Enviarme un código' }).click();
    await expect(docente.getByText(/Te enviamos un código de 6 dígitos/)).toBeVisible();
    await docente.getByLabel('Código').fill(codigoPara('bsalazari@undac.edu.pe'));
    await docente.getByRole('button', { name: 'Continuar' }).click();
    await expect(docente.getByText('Bruno Salazar Inga')).toBeVisible();
    // Al docente no se le pide el semestre.
    await expect(docente.getByLabel('Semestre que cursas')).toHaveCount(0);
    await docente.getByLabel('Contraseña', { exact: true }).fill('clave-del-docente');
    await docente.getByLabel('Repite la contraseña').fill('clave-del-docente');
    await sacar(docente, 'registro-04-docente');
    await docente.getByRole('button', { name: 'Crear mi cuenta' }).click();
    await expect(docente.getByText(/Centro de mando/)).toBeVisible();
    // Nace con DOCENTE y TUTOR: firma, asi que tiene bandeja.
    await expect(menu(docente, 'Bandeja')).toBeVisible();
  });

  await test.step('5. contraseña asignada al personal y restablecida al docente', async () => {
    await menu(admin, 'Padrón').click();
    await admin.getByRole('radio', { name: /Estudiantes/ }).click();
    const fila = admin.getByRole('listitem').filter({ hasText: 'rcondorih@undac.edu.pe' });
    await expect(fila.getByText('Con cuenta')).toBeVisible();

    await menu(admin, 'Cuentas').click();
    await admin.getByRole('button', { name: 'Crear cuenta de personal' }).click();
    const ventana = admin.getByRole('dialog', { name: 'Crear cuenta de personal' });
    await ventana.getByLabel('Correo').fill('nueva.secretaria@convoca.test');
    await ventana.getByLabel('Nombres').fill('Marta');
    await ventana.getByLabel('Apellidos').fill('Yauri Poma');
    await ventana.getByRole('checkbox', { name: 'Secretaría' }).check();
    await ventana.getByRole('checkbox', { name: 'Promotor' }).check();
    await ventana.getByRole('button', { name: 'Generar' }).click();
    const asignada = await ventana.getByLabel('Contraseña').inputValue();
    expect(asignada).toMatch(/^[A-Za-z0-9]{14}$/);
    await ventana.getByRole('button', { name: 'Crear la cuenta' }).click();
    const aviso = admin.getByRole('status').filter({ hasText: 'Cuenta creada para' });
    await expect(aviso).toContainText('nueva.secretaria@convoca.test');
    await expect(aviso).toContainText(asignada);
    await sacar(admin, 'usuarios-01-contrasena-asignada');
    await aviso.getByRole('button', { name: 'Listo, ya la tengo' }).click();
    // Se mostro una sola vez.
    await expect(admin.getByText(asignada)).toHaveCount(0);
    const nueva = admin.getByRole('listitem').filter({ hasText: 'nueva.secretaria@convoca.test' });
    await expect(nueva.getByRole('button', { name: 'Quitar el rol Secretaría' })).toBeVisible();
    await sacar(admin, 'usuarios-02-lista');

    // Entra con la asignada: antes de cualquier cosa, la cambia.
    const secretaria = await nuevaPagina(browser);
    await secretaria.goto('/tramites');
    await secretaria.getByLabel('Correo').fill('nueva.secretaria@convoca.test');
    await secretaria.getByLabel('Contraseña', { exact: true }).fill(asignada);
    await secretaria.getByRole('button', { name: 'Entrar' }).click();
    await expect(secretaria.getByRole('heading', { name: 'Elige tu contraseña' })).toBeVisible();
    await sacar(secretaria, 'primer-ingreso-01');
    await secretaria.getByLabel('La contraseña que te dieron').fill(asignada);
    await secretaria.getByLabel('Contraseña nueva', { exact: true }).fill('clave-de-la-secretaria');
    await secretaria.getByLabel('Repite la contraseña nueva').fill('clave-de-la-secretaria');
    await secretaria.getByRole('button', { name: 'Guardar y entrar' }).click();
    // Sigue a donde iba.
    await expect(secretaria.getByRole('heading', { name: 'Mis trámites' })).toBeVisible();

    // Y desde Mi cuenta la cambia otra vez, con la actual.
    await secretaria.getByRole('link', { name: 'Mi cuenta' }).first().click();
    await secretaria.getByLabel('Contraseña actual').fill('clave-de-la-secretaria');
    await secretaria
      .getByLabel('Contraseña nueva', { exact: true })
      .fill('otra-clave-de-la-secretaria');
    await secretaria.getByLabel('Repite la contraseña nueva').fill('otra-clave-de-la-secretaria');
    await secretaria.getByRole('button', { name: 'Cambiar mi contraseña' }).click();
    await expect(secretaria.getByRole('status')).toContainText('cambiaste tu contraseña');
    await sacar(secretaria, 'mi-cuenta-01');

    // El docente olvido su contrasena: el admin le da una temporal.
    await admin.getByLabel('Mostrar').selectOption('todos');
    await admin.getByLabel('Buscar cuentas').fill('bsalazari');
    const bruno = admin.getByRole('listitem').filter({ hasText: 'bsalazari@undac.edu.pe' });
    await bruno.getByRole('button', { name: 'Restablecer contraseña' }).click();
    const ventanaClave = admin.getByRole('dialog', { name: 'Restablecer contraseña' });
    await ventanaClave.getByRole('button', { name: 'Generar' }).click();
    const temporal = await ventanaClave.getByLabel('Contraseña temporal').inputValue();
    await ventanaClave.getByRole('button', { name: 'Restablecer', exact: true }).click();
    const restablecida = admin.getByRole('status').filter({ hasText: 'Contraseña restablecida' });
    await expect(restablecida).toContainText(temporal);
    await sacar(admin, 'usuarios-03-restablecida');
    await restablecida.getByRole('button', { name: 'Listo, ya la tengo' }).click();

    const docente2 = await nuevaPagina(browser);
    await docente2.goto('/entrar');
    await docente2.getByLabel('Correo').fill('bsalazari@undac.edu.pe');
    await docente2.getByLabel('Contraseña', { exact: true }).fill(temporal);
    await docente2.getByRole('button', { name: 'Entrar' }).click();
    await docente2.getByLabel('La contraseña que te dieron').fill(temporal);
    await docente2.getByLabel('Contraseña nueva', { exact: true }).fill('la-nueva-del-docente');
    await docente2.getByLabel('Repite la contraseña nueva').fill('la-nueva-del-docente');
    await docente2.getByRole('button', { name: 'Guardar y entrar' }).click();
    await expect(menu(docente2, 'Bandeja')).toBeVisible();
  });
});
