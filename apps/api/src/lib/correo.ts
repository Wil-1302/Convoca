import { appendFile } from 'node:fs/promises';
import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';
import { AppError } from './app-error.js';

export interface Correo {
  para: string;
  asunto: string;
  texto: string;
  /** Todo correo lleva un boton con su enlace directo a Convoca (ver `enlaceWeb`). */
  boton: { texto: string; url: string };
}

/** Un enlace a una pantalla de la web publica (WEB_URL_PUBLICA), con su query. */
export function enlaceWeb(ruta: string, query: Record<string, string> = {}): string {
  const url = new URL(ruta, `${env.WEB_URL_PUBLICA}/`);
  for (const [clave, valor] of Object.entries(query)) url.searchParams.set(clave, valor);
  return url.toString();
}

const escapar = (texto: string): string =>
  texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** El texto plano termina con el enlace escrito, para quien no ve HTML. */
const textoPlano = (correo: Correo): string =>
  `${correo.texto}\n\n${correo.boton.texto}: ${correo.boton.url}`;

/**
 * La version HTML: el mismo texto (cada linea en blanco separa un parrafo) y el boton.
 * Estilos en linea y una tabla para el boton: es lo que respetan los clientes de correo.
 */
export function htmlDelCorreo(correo: Correo): string {
  const parrafos = correo.texto
    .split(/\n{2,}/)
    .map(
      (p) =>
        `<p style="margin:0 0 14px;line-height:1.5">${escapar(p).replaceAll('\n', '<br>')}</p>`,
    )
    .join('');
  const url = escapar(correo.boton.url);
  return [
    '<!doctype html><html lang="es"><body style="margin:0;padding:24px;background:#f4f6fa">',
    '<div style="max-width:520px;margin:0 auto;font-family:Arial,Helvetica,sans-serif;',
    'font-size:15px;color:#0b1220">',
    parrafos,
    '<table role="presentation" cellspacing="0" cellpadding="0" style="margin:8px 0 18px">',
    `<tr><td style="border-radius:8px;background:#0c7fa0"><a href="${url}" `,
    'style="display:inline-block;padding:12px 20px;color:#ffffff;font-weight:bold;',
    `text-decoration:none;border-radius:8px">${escapar(correo.boton.texto)}</a></td></tr>`,
    '</table>',
    '<p style="margin:0;font-size:13px;color:#4a5568">Si el botón no funciona, copia este ',
    `enlace en tu navegador:<br><a href="${url}" style="color:#0c7fa0;word-break:break-all">`,
    `${url}</a></p>`,
    '</div></body></html>',
  ].join('');
}

/** El servidor de correo que el ADMIN guardo y probo en el panel (contrasena ya descifrada). */
export interface ServidorSmtp {
  host: string;
  puerto: number;
  seguro: boolean;
  usuario: string;
  password: string;
  remitente: string;
}

/**
 * De donde sale el servidor activo: lo registra el servicio de configuracion (solo los
 * servicios leen la base). Sin registrar, o sin servidor probado, no hay correo.
 */
let servidorActivo: () => Promise<ServidorSmtp | null> = () => Promise.resolve(null);

export function registrarServidorSmtp(obtener: () => Promise<ServidorSmtp | null>): void {
  servidorActivo = obtener;
}

function transporteSmtp(smtp: ServidorSmtp): Transporter {
  return nodemailer.createTransport({
    host: smtp.host,
    port: smtp.puerto,
    secure: smtp.seguro,
    // Sin TLS directo, STARTTLS obligatorio: las credenciales nunca viajan en claro.
    requireTLS: !smtp.seguro,
    auth: { user: smtp.usuario, pass: smtp.password },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

const mensajeSmtp = (smtp: ServidorSmtp, correo: Correo) => ({
  from: smtp.remitente,
  to: correo.para,
  subject: correo.asunto,
  text: textoPlano(correo),
  html: htmlDelCorreo(correo),
});

/** Anota el correo en el buzon de pruebas (solo e2e) y, con "consola", en la consola. */
async function alBuzon(correo: Correo): Promise<void> {
  if (env.CORREO_BUZON) {
    await appendFile(env.CORREO_BUZON, `${JSON.stringify({ ...correo, en: new Date() })}\n`);
  }
  if (env.CORREO_MODO === 'consola' && env.NODE_ENV !== 'test') {
    console.log(`[correo] para ${correo.para} · ${correo.asunto}\n${textoPlano(correo)}`);
  }
}

/**
 * Envia un correo con el servidor del panel. Con CORREO_MODO=consola (solo desarrollo y
 * tests) lo escribe en la consola de la API; con "ninguno" (la demo) no hace nada; sin un
 * servidor probado tampoco (los avisos se pierden; los codigos no se piden sin correo). Si
 * el servidor falla responde 503: el usuario puede pedir otro codigo.
 */
export async function enviarCorreo(correo: Correo): Promise<void> {
  if (env.CORREO_MODO === 'ninguno') {
    // La demo: no sale nada, y no se anota a quien ni que (podria llevar un codigo).
    console.log('[correo] la demo no envia correos: omitido');
    return;
  }
  if (env.CORREO_MODO === 'consola') {
    await alBuzon(correo);
    return;
  }
  const smtp = await servidorActivo();
  if (!smtp) {
    console.log('[correo] sin servidor de correo configurado: omitido');
    return;
  }
  try {
    await transporteSmtp(smtp).sendMail(mensajeSmtp(smtp, correo));
  } catch (error) {
    // Sin el mensaje del servidor (puede repetir la direccion o datos de la cuenta).
    console.error('[correo] no se pudo enviar:', codigoDeError(error));
    throw new AppError(
      503,
      'CORREO_NO_ENVIADO',
      'No pudimos enviar el correo. Intenta de nuevo en unos minutos.',
    );
  }
}

/** El codigo de nodemailer (EAUTH, ECONNECTION...), nunca su mensaje. */
function codigoDeError(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return typeof error.code === 'string' ? error.code : 'error';
  }
  return error instanceof Error ? error.name : 'error';
}

/**
 * El correo de prueba del panel, con el servidor que se acaba de guardar (aunque todavia no
 * este probado). Si falla, dice que revisar sin repetir lo que respondio el servidor.
 */
export async function probarServidorSmtp(smtp: ServidorSmtp, correo: Correo): Promise<void> {
  if (env.CORREO_MODO !== 'smtp') {
    await alBuzon(correo);
    return;
  }
  try {
    await transporteSmtp(smtp).sendMail(mensajeSmtp(smtp, correo));
  } catch (error) {
    const codigo = codigoDeError(error);
    console.error('[correo] fallo el correo de prueba:', codigo);
    const que =
      codigo === 'EAUTH'
        ? 'El servidor no aceptó la cuenta o la contraseña de aplicación: revísalas.'
        : ['ECONNECTION', 'ETIMEDOUT', 'EDNS', 'ESOCKET', 'ETLS'].includes(codigo)
          ? `No pudimos conectar con ${smtp.host}:${smtp.puerto}: revisa el servidor, el puerto y el cifrado.`
          : codigo === 'EENVELOPE'
            ? 'El servidor rechazó el remitente o el destinatario: revisa el remitente.'
            : 'El servidor de correo rechazó el envío: revisa los datos.';
    throw new AppError(502, 'CORREO_PRUEBA_FALLIDA', que);
  }
}
