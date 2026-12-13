import { expect, test, type Page } from '@playwright/test';
import { entrar } from './apoyo';
import { CONTRASENA } from './entorno';

/**
 * Fluidez con la CPU ralentizada 4x (Chrome DevTools, Emulation.setCPUThrottlingRate):
 * navegar entre pantallas y hacer scroll en el Inicio, en la cartelera con 60 eventos mas y
 * en la galeria. Mide la duracion de cada
 * cuadro con requestAnimationFrame. Solo corre con RENDIMIENTO=1 (los tiempos dependen de la
 * maquina): `make rendimiento`.
 */
test.skip(!process.env.RENDIMIENTO, 'Solo con RENDIMIENTO=1');

interface Medida {
  cuadros: number;
  p50: number;
  p95: number;
  largos: number;
}

async function medir(pagina: Page, accion: () => Promise<void>): Promise<Medida> {
  await pagina.evaluate(() => {
    const w = window as unknown as { __cuadros: number[]; __midiendo: boolean };
    w.__cuadros = [];
    w.__midiendo = true;
    let antes = performance.now();
    const tic = (t: number) => {
      w.__cuadros.push(t - antes);
      antes = t;
      if (w.__midiendo) requestAnimationFrame(tic);
    };
    requestAnimationFrame(tic);
  });
  await accion();
  const cuadros = await pagina.evaluate(() => {
    const w = window as unknown as { __cuadros: number[]; __midiendo: boolean };
    w.__midiendo = false;
    return w.__cuadros.slice(1);
  });
  const orden = [...cuadros].sort((a, b) => a - b);
  const p = (q: number) => orden[Math.min(orden.length - 1, Math.floor(orden.length * q))] ?? 0;
  return {
    cuadros: cuadros.length,
    p50: p(0.5),
    p95: p(0.95),
    largos: cuadros.filter((c) => c > 50).length,
  };
}

async function desplazar(pagina: Page) {
  await pagina.mouse.move(400, 400);
  for (let i = 0; i < 30; i++) {
    await pagina.mouse.wheel(0, 180);
    await pagina.waitForTimeout(50);
  }
  for (let i = 0; i < 30; i++) {
    await pagina.mouse.wheel(0, -180);
    await pagina.waitForTimeout(50);
  }
}

const TIPOS = ['HACKATON', 'CONGRESO', 'CONCURSO', 'TALLER', 'FERIA', 'BECA', 'OTRO'] as const;
const MODALIDADES = ['PRESENCIAL', 'VIRTUAL', 'HIBRIDO'] as const;

/** 60 eventos del director (nacen verificados), con cierres repartidos en las proximas semanas. */
async function sembrarCartelera(pagina: Page, cantidad: number): Promise<void> {
  const login = await pagina.request.post('/api/auth/login', {
    data: { email: 'director@convoca.test', password: CONTRASENA },
  });
  const { data } = (await login.json()) as { data: { accessToken: string } };
  const dia = 86_400_000;
  for (let i = 0; i < cantidad; i++) {
    const inicio = Date.now() + (3 + i) * dia;
    const respuesta = await pagina.request.post('/api/eventos', {
      headers: { Authorization: `Bearer ${data.accessToken}` },
      data: {
        titulo: `Evento de carga ${String(i + 1).padStart(2, '0')}`,
        tipo: TIPOS[i % TIPOS.length],
        modalidad: MODALIDADES[i % MODALIDADES.length],
        organizador: 'Prueba de rendimiento',
        descripcion: 'Evento inventado para medir la cartelera con muchos eventos.',
        sede: i % 3 === 1 ? null : 'Auditorio',
        ciudad: i % 3 === 1 ? null : 'Cerro de Pasco',
        fechaInicio: new Date(inicio).toISOString(),
        fechaFin: new Date(inicio + dia / 2).toISOString(),
        inscripcionCierra: new Date(Date.now() + (1 + (i % 9)) * dia).toISOString(),
      },
    });
    expect(respuesta.status()).toBe(201);
  }
}

/**
 * Los cuadros llegan en escalones de la pantalla (a 60 Hz: 16,7, 33,3, 50 ms...).
 *
 * - Las pantallas que usan los estudiantes: como mucho dos cuadros (33,3 ms; limite 34), es
 *   decir 30 cuadros por segundo en el percentil 95 con la CPU 4x mas lenta.
 * - La galeria (/ui) es una herramienta interna del equipo que pone todos los componentes en
 *   todos sus estados a la vez (varias lineas de firmas latiendo, sellos, contadores,
 *   graficos), algo que ninguna pantalla real junta. Tiene su propio limite en el escalon
 *   siguiente: tres cuadros (50 ms; limite 51, porque el escalon mide 50,0 justo), 20 cuadros
 *   por segundo. Asi la galeria no obliga a simplificar las pantallas reales.
 */
function limite(nombre: string): number {
  return nombre === 'scroll en la galeria' ? 51 : 34;
}

test('fluidez con la CPU 4x mas lenta', async ({ page }) => {
  await entrar(page, 'director');
  await sembrarCartelera(page, 60);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  const resultados: Record<string, Medida> = {};
  resultados['scroll en el Inicio'] = await medir(page, () => desplazar(page));

  const menu = page.getByRole('navigation', { name: 'Principal' }).getByRole('link');
  resultados['navegacion entre pantallas'] = await medir(page, async () => {
    for (const destino of ['Cartelera', 'Mis trámites', 'Bandeja', 'Inicio']) {
      await menu.filter({ hasText: destino }).click();
      await page.waitForTimeout(700);
    }
  });

  await menu.filter({ hasText: 'Cartelera' }).click();
  await expect(page.getByRole('link', { name: /Evento de carga/ }).first()).toBeVisible();
  resultados['scroll en la cartelera (60 eventos mas)'] = await medir(page, () => desplazar(page));

  await page.goto('/ui');
  await page.waitForTimeout(500);
  resultados['scroll en la galeria'] = await medir(page, () => desplazar(page));

  console.log(JSON.stringify(resultados, null, 2));
  for (const [nombre, m] of Object.entries(resultados)) {
    expect(m.p95, `${nombre}: p95 de ${m.p95.toFixed(1)} ms`).toBeLessThan(limite(nombre));
  }
});
