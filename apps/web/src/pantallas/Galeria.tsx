import { m } from 'motion/react';
import { Fondo } from '../layout/Fondo';
import { Marca } from '../layout/Marca';
import { variantesPagina } from '../ui/movimiento';
import { Bandeja } from './galeria/Bandeja';
import { Cartelera } from './galeria/Cartelera';
import { Componentes, Estructura } from './galeria/Componentes';
import { Cuentas } from './galeria/Cuentas';
import { Fundamentos } from './galeria/Fundamentos';
import { Ilustraciones } from './galeria/Ilustraciones';
import { PiezasMando, Tableros } from './galeria/Mando';
import { Tramites } from './galeria/Tramites';

const INDICE = [
  ['color', 'Color'],
  ['capas', 'Capas'],
  ['tipografia', 'Tipografía'],
  ['brillo', 'Brillo'],
  ['movimiento', 'Movimiento'],
  ['estructura', 'Estructura'],
  ['componentes', 'Componentes'],
  ['cartelera', 'Cartelera'],
  ['tramites', 'Trámites'],
  ['bandeja', 'Bandeja'],
  ['mando', 'Mando'],
  ['tableros', 'Tableros'],
  ['cuentas', 'Cuentas'],
  ['ilustraciones', 'Ilustraciones'],
] as const;

/**
 * Galeria (/ui): la referencia del sistema visual. Cada componente de src/ui, src/ui/mando,
 * src/layout, los tableros del Inicio y las piezas de cuentas y padron, en cada estado, con datos ficticios. Ningun
 * componente existe si no esta aqui (lo comprueba e2e/galeria.spec.ts).
 */
export function Galeria() {
  return (
    <div className="relative min-h-dvh">
      <Fondo />
      <header className="capa-flotante sticky top-0 z-30 border-b border-borde">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-3 py-2 sm:px-6 md:flex-row md:items-center md:justify-between">
          <Marca />
          <nav
            aria-label="Índice de la galería"
            className="-mx-3 overflow-x-auto px-3 [scrollbar-width:none] md:mx-0 md:px-0"
          >
            <ul className="flex gap-1 whitespace-nowrap">
              {INDICE.map(([id, texto]) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className="inline-flex min-h-11 items-center rounded-control px-2.5 font-cifra text-[12px] text-texto-2 hover:bg-texto/6 hover:text-texto"
                  >
                    {texto}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <m.main
        {...variantesPagina}
        className="mx-auto flex max-w-6xl flex-col gap-14 px-3 pt-8 pb-16 sm:px-6"
      >
        <header className="flex flex-col gap-2">
          <p className="font-cifra text-[12px] tracking-[0.08em] text-acento uppercase">
            Sistema visual · convoca-ui
          </p>
          <h1 className="text-[34px] sm:text-[44px]">Galería de componentes</h1>
          <p className="max-w-2xl text-texto-2">
            La referencia de Convoca: tokens, capas, brillo, movimiento y cada componente en cada
            estado. Si un componente no está aquí, no existe.
          </p>
        </header>
        <Fundamentos />
        <Estructura />
        <Componentes />
        <Cartelera />
        <Tramites />
        <Bandeja />
        <PiezasMando />
        <Tableros />
        <Cuentas />
        <Ilustraciones />
      </m.main>
    </div>
  );
}
