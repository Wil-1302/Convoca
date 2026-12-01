import { describe, expect, it } from 'vitest';
import { interpretarRobots } from '../src/robots.js';

describe('interpretarRobots', () => {
  const texto = `
# comentario
User-agent: *
Disallow: /privado/
Allow: /privado/publico
Disallow: /*.pdf$
Crawl-delay: 5

User-agent: ConvocaAgregador
User-agent: OtroBot
Disallow: /api/interna
Crawl-delay: 3
`;

  it('usa el grupo propio si existe (por nombre, sin importar mayusculas)', () => {
    const reglas = interpretarRobots(texto, 'convocaagregador');
    expect(reglas.permite('/api/interna/x')).toBe(false);
    expect(reglas.permite('/privado/algo')).toBe(true); // las reglas de * no aplican
    expect(reglas.crawlDelayMs).toBe(3000);
  });

  it('si no, el de *: gana la regla mas larga y los comodines funcionan', () => {
    const reglas = interpretarRobots(texto, 'Desconocido');
    expect(reglas.permite('/privado/algo')).toBe(false);
    expect(reglas.permite('/privado/publico/pagina')).toBe(true);
    expect(reglas.permite('/docs/bases.pdf')).toBe(false);
    expect(reglas.permite('/docs/bases.pdf?x=1')).toBe(true); // $ ancla el final
    expect(reglas.permite('/')).toBe(true);
    expect(reglas.crawlDelayMs).toBe(5000);
  });

  it('un Disallow vacio no prohibe nada (el robots.txt real de Devpost)', () => {
    const devpost = 'User-agent: *\nDisallow:\n\nUser-agent: BLEXBot\nDisallow: /\n';
    expect(interpretarRobots(devpost, 'ConvocaAgregador').permite('/api/hackathons')).toBe(true);
    expect(interpretarRobots(devpost, 'BLEXBot').permite('/api/hackathons')).toBe(false);
  });
});
