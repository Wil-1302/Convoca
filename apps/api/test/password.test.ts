import { describe, expect, it } from 'vitest';
import { hashPassword, verificarPassword } from '../src/lib/password.js';

describe('password', () => {
  it('verifica la contrasena correcta y rechaza otra', async () => {
    const hash = await hashPassword('Convoca2026!');
    expect(hash).toMatch(/^scrypt\$16384\$8\$1\$/);
    expect(await verificarPassword('Convoca2026!', hash)).toBe(true);
    expect(await verificarPassword('convoca2026!', hash)).toBe(false);
  });

  it('usa sal aleatoria', async () => {
    expect(await hashPassword('igual')).not.toBe(await hashPassword('igual'));
  });

  it('rechaza un hash con formato invalido', async () => {
    expect(await verificarPassword('x', 'bcrypt$abc')).toBe(false);
  });
});
