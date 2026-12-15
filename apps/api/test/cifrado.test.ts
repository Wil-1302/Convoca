import { describe, expect, it } from 'vitest';
import { cifrar, descifrar } from '../src/lib/cifrado.js';

describe('cifrado de la contrasena SMTP (AES-256-GCM con CORREO_CLAVE)', () => {
  it('descifra lo que cifra, y cada vez con otro IV', () => {
    const a = cifrar('abcdefghijklmnop');
    const b = cifrar('abcdefghijklmnop');
    expect(a).not.toBe(b);
    expect(a).not.toContain('abcdefghijklmnop');
    expect(a.startsWith('v1:')).toBe(true);
    expect(descifrar(a)).toBe('abcdefghijklmnop');
  });

  it('un valor alterado o de otro formato no se descifra', () => {
    const [version, iv, etiqueta, datos] = cifrar('secreto').split(':');
    const otroDato = Buffer.from(datos ?? '', 'base64');
    otroDato[0] = (otroDato[0] ?? 0) ^ 1;
    expect(descifrar([version, iv, etiqueta, otroDato.toString('base64')].join(':'))).toBeNull();
    expect(descifrar('secreto')).toBeNull();
    expect(descifrar(`v2:${iv}:${etiqueta}:${datos}`)).toBeNull();
  });
});
