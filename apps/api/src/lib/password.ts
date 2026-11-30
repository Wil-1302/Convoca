import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

/**
 * Hash de contrasenas con scrypt (node:crypto, sin dependencias externas).
 * Formato almacenado: scrypt$N$r$p$<sal base64>$<hash base64>
 */
const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number },
) => Promise<Buffer>;

const N = 16384;
const R = 8;
const P = 1;
const LONGITUD = 64;

export async function hashPassword(password: string): Promise<string> {
  const sal = randomBytes(16);
  const hash = await scryptAsync(password, sal, LONGITUD, { N, r: R, p: P });
  return ['scrypt', N, R, P, sal.toString('base64'), hash.toString('base64')].join('$');
}

export async function verificarPassword(password: string, almacenado: string): Promise<boolean> {
  const [algoritmo, n, r, p, sal, hash] = almacenado.split('$');
  if (algoritmo !== 'scrypt' || !n || !r || !p || !sal || !hash) return false;

  const esperado = Buffer.from(hash, 'base64');
  const calculado = await scryptAsync(password, Buffer.from(sal, 'base64'), esperado.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return timingSafeEqual(esperado, calculado);
}
