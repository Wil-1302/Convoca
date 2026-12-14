import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { recorrer } from './apoyo';

const captura = (nombre: string) =>
  fileURLToPath(new URL(`./capturas/${nombre}.png`, import.meta.url));
const src = (ruta: string) => fileURLToPath(new URL(`../apps/web/src/${ruta}`, import.meta.url));

/**
 * Componentes que no se muestran en la galeria, con su motivo. Todo lo demas que exporten
 * ui/, ui/mando/, layout/, pantallas/inicio/ y las piezas de cuentas, padron y usuarios tiene que aparecer en ella (skill convoca-ui:
 * "ningun componente existe si no esta en la galeria").
 */
const FUERA_DE_LA_GALERIA: Record<string, string> = {
  Marco: 'es el marco de la app; sus piezas (Marca, NavLateral, NavInferior, Pie...) si estan',
  Campana: 'necesita sesion y la API de avisos; se revisa dentro del marco',
  ConSesion: 'no pinta nada propio: decide si hay sesion',
  AvisoConexion:
    'solo aparece sin conexion (lo prueba accesibilidad.spec); su tarjeta, TarjetaSinConexion, si esta',
  FranjaDemo: 'solo aparece en la demo (lo prueba demo.spec); su franja, TiraDemo, si esta',
  MarcoAcceso:
    'es la pantalla entera (fondo fijo y pie); sus piezas (Pasos y los Paso*) si estan, y se ve en /registro',
};

function componentesExportados(): string[] {
  const carpetas = [
    'ui',
    'ui/mando',
    'layout',
    'pantallas/inicio',
    'pantallas/cuentas',
    'pantallas/padron',
    'pantallas/usuarios',
  ];
  const nombres = new Set<string>();
  for (const carpeta of carpetas) {
    for (const archivo of readdirSync(src(carpeta))) {
      if (!archivo.endsWith('.tsx')) continue;
      const codigo = readFileSync(src(`${carpeta}/${archivo}`), 'utf8');
      for (const m of codigo.matchAll(/export (?:function|const) ([A-Z]\w*)/g)) {
        if (m[1]) nombres.add(m[1]);
      }
    }
  }
  return [...nombres].sort();
}

function codigoDeLaGaleria(): string {
  const piezas = readdirSync(src('pantallas/galeria')).map((a) =>
    readFileSync(src(`pantallas/galeria/${a}`), 'utf8'),
  );
  return [readFileSync(src('pantallas/Galeria.tsx'), 'utf8'), ...piezas].join('\n');
}

test('todo componente esta en la galeria', () => {
  const galeria = codigoDeLaGaleria();
  const faltan = componentesExportados().filter(
    (nombre) => !(nombre in FUERA_DE_LA_GALERIA) && !new RegExp(`<${nombre}[\\s/>]`).test(galeria),
  );
  expect(faltan, 'Componentes que no aparecen en /ui').toEqual([]);
});

/** Capturas de la galeria a 360 y 1280 px, y el contraste AA de cada capa. */
for (const ancho of [360, 1280]) {
  test(`galeria a ${ancho} px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 900 });
    await page.goto('/ui');
    await expect(page.getByRole('heading', { name: 'Galería de componentes' })).toBeVisible();
    // El contraste de cada capa, medido en el navegador con los tokens reales.
    await expect(page.getByTestId('contraste')).toHaveAttribute('data-fallas', '0');
    await recorrer(page);
    await page.screenshot({ path: captura(`galeria-${ancho}`), fullPage: true });
  });
}
