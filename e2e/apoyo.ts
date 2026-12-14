import { expect, request, test, type Browser, type Page } from '@playwright/test';
import { ALTO_MOVIL, ANCHO_MOVIL, CONTRASENA } from './entorno';

/**
 * El celular barato con datos moviles: 360 px, la CPU 6 veces mas lenta y la red "Slow 3G"
 * de Chrome DevTools (2 s de latencia por peticion y 50 kB/s de bajada y de subida). Se usa
 * en el proyecto `celular-barato` (make rendimiento), contra la web compilada.
 */
export const PERFIL_CELULAR = {
  cpu: 6,
  latenciaMs: 2000,
  bajadaBytesPorSegundo: 50_000,
  subidaBytesPorSegundo: 50_000,
} as const;

/** Si la prueba corre en el proyecto del celular barato. */
export const enCelularBarato = (): boolean => test.info().project.name === 'celular-barato';

/** Ralentiza la CPU y la red de una pagina como el celular barato (antes de navegar). */
export async function aplicarPerfilCelular(pagina: Page): Promise<void> {
  const cdp = await pagina.context().newCDPSession(pagina);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: PERFIL_CELULAR.cpu });
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: PERFIL_CELULAR.latenciaMs,
    downloadThroughput: PERFIL_CELULAR.bajadaBytesPorSegundo,
    uploadThroughput: PERFIL_CELULAR.subidaBytesPorSegundo,
  });
}

/**
 * Una pagina nueva en su propio contexto: movil (360 px, tactil) o escritorio (1280 px). En
 * el proyecto del celular barato, con su CPU y su red.
 */
export async function nuevaPagina(navegador: Browser, escritorio = false): Promise<Page> {
  const contexto = await navegador.newContext({
    viewport: escritorio
      ? { width: 1280, height: 860 }
      : { width: ANCHO_MOVIL, height: ALTO_MOVIL },
    deviceScaleFactor: escritorio ? 1 : 2,
    isMobile: !escritorio,
    hasTouch: !escritorio,
    locale: 'es-PE',
    timezoneId: 'America/Lima',
  });
  const pagina = await contexto.newPage();
  if (enCelularBarato()) await aplicarPerfilCelular(pagina);
  return pagina;
}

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

/** Una sesion de la API con la cuenta de prueba de un rol, aparte de la del navegador. */
export async function apiComo(origen: string, rol: string) {
  // Un contexto propio: el de la pagina comparte cookies y le cambiaria la sesion.
  const api = await request.newContext({ baseURL: origen });
  const login = await api.post('/api/auth/login', {
    data: { email: `${rol}@convoca.test`, password: CONTRASENA },
  });
  const { data } = (await login.json()) as { data: { accessToken: string } };
  const headers = { Authorization: `Bearer ${data.accessToken}` };
  return {
    async pedir(metodo: 'get' | 'post' | 'patch', ruta: string, cuerpo?: unknown) {
      const res = await api[metodo](ruta, {
        headers,
        ...(cuerpo === undefined ? {} : { data: cuerpo }),
      });
      expect(res.ok(), await res.text()).toBe(true);
      return ((await res.json()) as { data: unknown }).data;
    },
    async subir(ruta: string, contenido: Buffer, tipo: string) {
      const res = await api.post(ruta, {
        headers: { ...headers, 'Content-Type': tipo },
        data: contenido,
      });
      expect(res.ok(), await res.text()).toBe(true);
    },
    cerrar: () => api.dispose(),
  };
}

/**
 * Un apoyo economico ENVIADO por el estudiante de prueba (por la API): pide `monto` soles
 * para pasajes, con su cotizacion. Devuelve id y codigo.
 */
export async function apoyoEnviado(
  origen: string,
  monto: number,
  cotizacion: Buffer,
): Promise<{ id: number; codigo: string }> {
  const api = await apiComo(origen, 'estudiante');
  const creada = (await api.pedir('post', '/api/solicitudes', {
    tipo: 'APOYO_ECONOMICO',
    montoSolicitado: monto,
    datos: {
      concepto: 'PASAJES',
      justificacion: 'Pasajes a Lima para la final nacional con mi equipo.',
    },
  })) as { id: number; codigo: string };
  await api.subir(
    `/api/solicitudes/${creada.id}/adjuntos?campo=cotizacion&nombre=cotizacion.pdf`,
    cotizacion,
    'application/pdf',
  );
  await api.pedir('post', `/api/solicitudes/${creada.id}/enviar`);
  await api.cerrar();
  return creada;
}
