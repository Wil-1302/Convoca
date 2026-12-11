import { RotateCcw } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Boton } from '../../ui/Boton';
import { cx } from '../../ui/cx';

/** Una seccion de la galeria, con ancla para el indice. */
export function Seccion({
  id,
  titulo,
  bajada,
  children,
}: {
  id: string;
  titulo: string;
  bajada?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titulo`}
      className="flex scroll-mt-32 flex-col gap-5 [contain-intrinsic-size:auto_1500px] [content-visibility:auto]"
    >
      <header className="flex flex-col gap-1 border-t border-borde-fuerte pt-6">
        <p className="font-cifra text-[11px] tracking-[0.08em] text-acento uppercase">#{id}</p>
        <h2 id={`${id}-titulo`} className="text-[26px]">
          {titulo}
        </h2>
        {bajada && <p className="max-w-2xl text-texto-2">{bajada}</p>}
      </header>
      {children}
    </section>
  );
}

/** Un componente con su nombre y, si hace falta, una nota de cuando se usa. */
export function Muestra({
  nombre,
  nota,
  children,
  className,
  ancha = false,
}: {
  nombre: string;
  nota?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Ocupa las dos columnas de la rejilla. */
  ancha?: boolean;
}) {
  return (
    <div className={cx('flex min-w-0 flex-col gap-3', ancha && 'md:col-span-2', className)}>
      <div className="flex flex-col gap-0.5">
        <h3 className="font-cifra text-[13px] font-medium text-texto">{`<${nombre}>`}</h3>
        {nota && <p className="text-[13px] text-texto-2">{nota}</p>}
      </div>
      {children}
    </div>
  );
}

/** Rotulo de un estado dentro de una muestra. */
export function Rotulo({ children }: { children: ReactNode }) {
  return (
    <p className="font-cifra text-[11px] tracking-[0.08em] text-texto-2 uppercase">{children}</p>
  );
}

/** Rejilla de muestras: una columna en movil, dos desde md. */
export function Rejilla({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-8 md:grid-cols-2">{children}</div>;
}

/** Vuelve a montar su contenido para repetir una animacion de entrada. */
export function Repetir({ children, className }: { children: ReactNode; className?: string }) {
  const [vez, setVez] = useState(0);
  return (
    <div className={cx('flex flex-col items-start gap-3', className)}>
      <div key={vez} className="w-full">
        {children}
      </div>
      <Boton
        variante="fantasma"
        icono={RotateCcw}
        onClick={() => {
          setVez((v) => v + 1);
        }}
      >
        Repetir
      </Boton>
    </div>
  );
}
