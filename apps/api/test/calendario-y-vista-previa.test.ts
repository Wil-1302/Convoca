import { describe, expect, it } from 'vitest';
import { tipoDeImagen } from '../src/dominio/archivos.js';
import { icsDeEvento, nombreIcs, plegar } from '../src/dominio/calendario.js';
import { htmlVistaPrevia, lineaDeCierre } from '../src/dominio/vista-previa.js';

const evento = {
  id: 7,
  titulo: 'Hackatón Andina: datos, minería; y agua',
  descripcion: 'Dos días.\nEn equipos de 4.',
  fechaInicio: new Date('2026-12-16T13:00:00Z'),
  fechaFin: new Date('2026-12-18T23:00:00Z'),
  inscripcionCierra: new Date('2026-12-12T04:59:59Z'),
  lugar: 'Auditorio, Cerro de Pasco, Peru',
  url: 'https://convoca.test/eventos/7',
};
const ahora = new Date('2026-12-10T15:00:00Z');

describe('icsDeEvento', () => {
  const ics = icsDeEvento(evento, ahora);
  const desplegado = ics.replace(/\r\n /g, '');

  it('es un VCALENDAR con un VEVENT en UTC y lineas CRLF', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).not.toMatch(/[^\r]\n/);
    expect(desplegado).toContain('UID:evento-7@convoca');
    expect(desplegado).toContain('DTSTAMP:20261210T150000Z');
    expect(desplegado).toContain('DTSTART:20261216T130000Z');
    expect(desplegado).toContain('DTEND:20261218T230000Z');
    expect(desplegado).toContain('TRIGGER:-P1D');
  });

  it('escapa comas, punto y coma y saltos de linea', () => {
    expect(desplegado).toContain('SUMMARY:Hackatón Andina: datos\\, minería\\; y agua');
    expect(desplegado).toContain('LOCATION:Auditorio\\, Cerro de Pasco\\, Peru');
    expect(desplegado).toContain('Dos días.\\nEn equipos de 4.');
  });

  it('dice hasta cuando hay inscripcion, en hora de Lima', () => {
    expect(desplegado).toMatch(
      /Inscripciones hasta el 11 de diciembre[^\\]*23:59 \(hora de Lima\)/,
    );
  });

  it('sin lugar no pone LOCATION', () => {
    expect(icsDeEvento({ ...evento, lugar: null }, ahora)).not.toContain('LOCATION');
  });

  it('pliega a 75 octetos sin partir una tilde', () => {
    const larga = `DESCRIPTION:${'á'.repeat(100)}`;
    const plegada = plegar(larga);
    for (const linea of plegada.split('\r\n')) {
      expect(new TextEncoder().encode(linea).length).toBeLessThanOrEqual(75);
    }
    expect(plegada.replace(/\r\n /g, '')).toBe(larga);
  });

  it('nombre de archivo ASCII', () => {
    expect(nombreIcs('Hackatón Andina: ¡2027!')).toBe('hackaton-andina-2027.ics');
    expect(nombreIcs('¿?')).toBe('evento.ics');
  });
});

describe('vista previa (Open Graph)', () => {
  const datos = {
    titulo: 'Taller "IA" <para> todos & más',
    resumen: 'Taller · En línea',
    inscripcionCierra: evento.inscripcionCierra,
    fechaInicio: evento.fechaInicio,
    url: 'https://convoca.test/eventos/7',
    imagen: { url: 'https://convoca.test/og-convoca.png', ancho: 1200, alto: 630 },
  };

  it('escapa el HTML de cada valor', () => {
    const html = htmlVistaPrevia(datos, ahora);
    expect(html).toContain(
      '<meta property="og:title" content="Taller &quot;IA&quot; &lt;para&gt; todos &amp; más">',
    );
    expect(html).not.toContain('<para>');
  });

  it('la linea de cierre: hasta cuando, cerradas o cuando empieza', () => {
    expect(lineaDeCierre(datos, ahora)).toBe('Inscripciones hasta el viernes, 11 de diciembre');
    expect(lineaDeCierre(datos, new Date('2026-12-13T00:00:00Z'))).toBe('Inscripciones cerradas');
    expect(lineaDeCierre({ ...datos, inscripcionCierra: null }, ahora)).toBe(
      'Empieza el miércoles, 16 de diciembre',
    );
  });

  it('sin medidas de la imagen no las inventa', () => {
    const html = htmlVistaPrevia({ ...datos, imagen: { url: 'https://x.test/a.png' } }, ahora);
    expect(html).not.toContain('og:image:width');
  });
});

describe('tipoDeImagen', () => {
  const ascii = (texto: string) => Array.from(new TextEncoder().encode(texto));
  it('reconoce WebP, PNG y JPG por sus bytes; nada mas', () => {
    const webp = new Uint8Array([...ascii('RIFF'), 1, 0, 0, 0, ...ascii('WEBPVP8 ')]);
    expect(tipoDeImagen(webp)).toBe('image/webp');
    expect(tipoDeImagen(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
      'image/png',
    );
    expect(tipoDeImagen(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(tipoDeImagen(new Uint8Array(ascii('%PDF-1.7')))).toBeNull();
    expect(
      tipoDeImagen(new Uint8Array([...ascii('RIFF'), 1, 0, 0, 0, ...ascii('WAVE')])),
    ).toBeNull();
  });
});
