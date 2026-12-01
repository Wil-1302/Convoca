import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';
import { errors, jwtVerify, SignJWT } from 'jose';
import { env } from '../config/env.js';
import { AppError } from './app-error.js';

/**
 * Access token: JWT HS256 de 15 minutos, viaja en el cuerpo y en Authorization: Bearer.
 * Solo lleva el id del usuario (sub); los roles se leen de la base en cada peticion
 * para que un rol vencido o un usuario desactivado dejen de valer de inmediato.
 *
 * Refresh token: 32 bytes aleatorios opacos (no es un JWT). En la base se guarda solo
 * su SHA-256: con alta entropia no hace falta un hash lento como el de contrasenas.
 */
export const DURACION_ACCESS_S = 15 * 60;
export const DURACION_REFRESH_MS = 7 * 24 * 60 * 60 * 1000;
/** Si llega el refresh inmediatamente anterior dentro de esta ventana, no es reuso. */
export const VENTANA_GRACIA_MS = 10_000;

const EMISOR = 'convoca-api';
const ALGORITMO = 'HS256';
const secreto = new TextEncoder().encode(env.JWT_SECRET);

export async function firmarAccessToken(usuarioId: number): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: ALGORITMO, typ: 'JWT' })
    .setSubject(String(usuarioId))
    .setIssuer(EMISOR)
    .setIssuedAt()
    .setExpirationTime(`${DURACION_ACCESS_S}s`)
    .sign(secreto);
}

/** Devuelve el id del usuario o lanza 401 (TOKEN_VENCIDO si solo expiro). */
export async function verificarAccessToken(token: string): Promise<number> {
  let sub: string | undefined;
  try {
    const { payload } = await jwtVerify(token, secreto, {
      issuer: EMISOR,
      algorithms: [ALGORITMO],
      requiredClaims: ['sub', 'exp'],
    });
    sub = payload.sub;
  } catch (error) {
    if (error instanceof errors.JWTExpired) {
      throw new AppError(401, 'TOKEN_VENCIDO', 'La sesion vencio: renueva el token');
    }
    throw AppError.noAutenticado('Token invalido');
  }

  const id = Number(sub);
  if (!Number.isSafeInteger(id) || id <= 0) throw AppError.noAutenticado('Token invalido');
  return id;
}

export function generarRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

// ---------------------------------------------------------------------------
// Ventana de gracia
// Al rotar se guarda el par recien emitido cifrado con AES-256-GCM, con una clave
// derivada (HKDF) del refresh ANTERIOR. Solo quien vuelve a presentar ese token puede
// recuperar el par; con la base sola no se obtiene ningun token utilizable.
// ---------------------------------------------------------------------------

export interface ParTokens {
  accessToken: string;
  refreshToken: string;
}

function claveDeGracia(tokenAnterior: string): Buffer {
  return Buffer.from(hkdfSync('sha256', tokenAnterior, 'convoca/refresh-gracia', 'sucesor', 32));
}

export function cifrarSucesor(tokenAnterior: string, par: ParTokens): string {
  const iv = randomBytes(12);
  const cifrador = createCipheriv('aes-256-gcm', claveDeGracia(tokenAnterior), iv);
  const cifrado = Buffer.concat([cifrador.update(JSON.stringify(par), 'utf8'), cifrador.final()]);
  return [iv, cifrador.getAuthTag(), cifrado].map((b) => b.toString('base64url')).join('.');
}

/** null si no corresponde a este token o esta alterado. */
export function descifrarSucesor(tokenAnterior: string, valor: string): ParTokens | null {
  const [iv, etiqueta, cifrado] = valor.split('.').map((p) => Buffer.from(p, 'base64url'));
  // Etiqueta completa de 16 bytes: GCM aceptaria una truncada, que es mas facil de forjar.
  if (iv?.length !== 12 || etiqueta?.length !== 16 || !cifrado) return null;
  try {
    const descifrador = createDecipheriv('aes-256-gcm', claveDeGracia(tokenAnterior), iv);
    descifrador.setAuthTag(etiqueta);
    const texto = Buffer.concat([descifrador.update(cifrado), descifrador.final()]).toString(
      'utf8',
    );
    const par = JSON.parse(texto) as Partial<ParTokens>;
    if (typeof par.accessToken !== 'string' || typeof par.refreshToken !== 'string') return null;
    return { accessToken: par.accessToken, refreshToken: par.refreshToken };
  } catch {
    return null;
  }
}
