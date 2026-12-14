import { ESCUELA } from '@convoca/compartido';
import { m } from 'motion/react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Fondo } from '../../layout/Fondo';
import { Logos } from '../../layout/Marca';
import { Pie } from '../../layout/Pie';
import { variantesPagina } from '../../ui/movimiento';
import { Pasos } from '../../ui/Pasos';

/**
 * Las pantallas sin sesion fuera del login (crear cuenta, recuperar la contrasena): logos,
 * una sola tarjeta en capa 2 con sus pasos y el pie de la escuela.
 */
export function MarcoAcceso({
  antetitulo,
  titulo,
  bajada,
  pasos,
  actual = 0,
  children,
  pie,
}: {
  antetitulo: string;
  titulo: string;
  bajada?: ReactNode;
  pasos?: readonly string[];
  actual?: number;
  children: ReactNode;
  pie?: ReactNode;
}) {
  return (
    <div className="relative flex min-h-dvh flex-col">
      <Fondo />
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-6 sm:px-8 md:py-10">
        <Link to="/entrar" className="flex w-fit items-center gap-4">
          <Logos alto={40} decorativo />
          <span className="flex flex-col">
            <span className="text-[22px] leading-none tracking-[-0.03em]">Convoca</span>
            <span className="font-cifra text-[11px] tracking-[0.08em] text-texto-2 uppercase">
              {ESCUELA.corto}
            </span>
          </span>
          <span className="sr-only">, ir a entrar</span>
        </Link>
        <m.section
          {...variantesPagina}
          aria-labelledby="titulo-acceso"
          className="flex flex-col gap-5 rounded-tarjeta border border-borde-fuerte bg-elevada p-5 sm:p-8"
        >
          <div className="flex flex-col gap-1">
            <p className="font-cifra text-[11px] tracking-[0.08em] text-texto-2 uppercase">
              {antetitulo}
            </p>
            <h1 id="titulo-acceso" className="text-[28px]">
              {titulo}
            </h1>
            {bajada && <p className="text-texto-2">{bajada}</p>}
          </div>
          {pasos && <Pasos pasos={pasos} actual={actual} />}
          {children}
        </m.section>
        {pie && (
          <div className="flex flex-col gap-2 text-center text-[14px] text-texto-2">{pie}</div>
        )}
      </div>
      <Pie className="mx-auto w-full max-w-6xl px-4 pb-6 sm:px-8" />
    </div>
  );
}
