import { describe, expect, it } from 'vitest';
import { enlaceWeb, htmlDelCorreo, type Correo } from '../src/lib/correo.js';

const correo: Correo = {
  para: 'ana@undac.edu.pe',
  asunto: 'Prueba',
  texto: 'Hola, <Ana> & "equipo":\nsegunda linea\n\nOtro parrafo',
  boton: { texto: 'Crear mi cuenta', url: enlaceWeb('/registro', { correo: 'ana@undac.edu.pe' }) },
};

describe('correos con boton', () => {
  it('enlaceWeb arma la URL publica con su query escapada', () => {
    expect(enlaceWeb('/recuperar', { correo: 'a+b@x.pe', paso: 'codigo' })).toBe(
      'http://localhost:5173/recuperar?correo=a%2Bb%40x.pe&paso=codigo',
    );
  });

  it('el HTML lleva el texto escapado, en parrafos, y el boton con su enlace', () => {
    const html = htmlDelCorreo(correo);
    expect(html).toContain('Hola, &#60;Ana&#62; &#38; &#34;equipo&#34;:<br>segunda linea');
    expect(html).not.toContain('<Ana>');
    expect(html.match(/<p /g)).toHaveLength(3); // dos parrafos y el enlace de respaldo
    expect(html).toContain('href="http://localhost:5173/registro?correo=ana%40undac.edu.pe"');
    expect(html).toContain('>Crear mi cuenta</a>');
  });
});
