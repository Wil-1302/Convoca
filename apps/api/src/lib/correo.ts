import { appendFile } from 'node:fs/promises';
import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';
import { AppError } from './app-error.js';

export interface Correo {
  para: string;
  asunto: string;
  texto: string;
}

let transporte: Transporter | undefined;

function transporteSmtp(): Transporter {
  transporte ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    // Sin TLS directo, STARTTLS obligatorio: las credenciales nunca viajan en claro.
    requireTLS: !env.SMTP_SECURE,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return transporte;
}

/**
 * Envia un correo. Con CORREO_MODO=consola (solo desarrollo y tests) lo escribe en la consola
 * de la API. Si el servidor SMTP falla responde 503: el usuario puede pedir otro codigo.
 */
export async function enviarCorreo(correo: Correo): Promise<void> {
  if (env.CORREO_BUZON) {
    await appendFile(env.CORREO_BUZON, `${JSON.stringify({ ...correo, en: new Date() })}\n`);
  }
  if (env.CORREO_MODO === 'consola') {
    if (env.NODE_ENV !== 'test') {
      console.log(`[correo] para ${correo.para} · ${correo.asunto}\n${correo.texto}`);
    }
    return;
  }
  try {
    await transporteSmtp().sendMail({
      from: env.SMTP_REMITENTE,
      to: correo.para,
      subject: correo.asunto,
      text: correo.texto,
    });
  } catch (error) {
    // Sin el mensaje del servidor (puede repetir la direccion o datos de la cuenta).
    console.error('[correo] no se pudo enviar:', error instanceof Error ? error.name : 'error');
    throw new AppError(
      503,
      'CORREO_NO_ENVIADO',
      'No pudimos enviar el correo. Intenta de nuevo en unos minutos.',
    );
  }
}
