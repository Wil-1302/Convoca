import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';

/**
 * Cifrado de secretos guardados en la base (la contrasena SMTP del panel): AES-256-GCM con
 * CORREO_CLAVE, que vive solo en el entorno. Formato: "v1:<iv>:<etiqueta>:<cifrado>" en
 * base64. Sin la clave, lo guardado no sirve; con otra clave, descifrar falla (GCM).
 */
const VERSION = 'v1';

const clave = (): Buffer => Buffer.from(env.CORREO_CLAVE, 'base64');

export function cifrar(texto: string): string {
  const iv = randomBytes(12);
  const cifrador = createCipheriv('aes-256-gcm', clave(), iv);
  const datos = Buffer.concat([cifrador.update(texto, 'utf8'), cifrador.final()]);
  const partes = [iv, cifrador.getAuthTag(), datos].map((p) => p.toString('base64'));
  return [VERSION, ...partes].join(':');
}

/** El texto, o null si no se puede descifrar (otra clave, o un valor alterado). */
export function descifrar(guardado: string): string | null {
  const [version, iv, etiqueta, datos] = guardado.split(':');
  if (version !== VERSION || !iv || !etiqueta || !datos) {
    return null;
  }
  try {
    const descifrador = createDecipheriv('aes-256-gcm', clave(), Buffer.from(iv, 'base64'));
    descifrador.setAuthTag(Buffer.from(etiqueta, 'base64'));
    return Buffer.concat([
      descifrador.update(Buffer.from(datos, 'base64')),
      descifrador.final(),
    ]).toString('utf8');
  } catch {
    return null;
  }
}
