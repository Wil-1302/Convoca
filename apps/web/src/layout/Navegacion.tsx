import type { PerfilUsuario } from '@convoca/compartido';
import { CircleUserRound, LogOut } from 'lucide-react';
import { m } from 'motion/react';
import { Link, NavLink } from 'react-router-dom';
import { cx } from '../ui/cx';
import { EASE_SALIDA } from '../ui/movimiento';
import { iniciales, nombre } from '../utils/formato';
import type { ItemNavegacion } from './navegacion';

/**
 * Cuantas cosas esperan en un destino (la bandeja). Neutro y quieto: no brilla ni late, y
 * su texto dice que es ("4 por firmar").
 */
export function ContadorNav({ cuenta, className }: { cuenta: number; className?: string }) {
  if (cuenta <= 0) return null;
  return (
    <span
      className={cx(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-texto px-1.5 font-cifra text-[11px] leading-none font-semibold text-fondo tabular-nums',
        className,
      )}
    >
      {cuenta > 99 ? '99+' : cuenta}
      <span className="sr-only"> por firmar</span>
    </span>
  );
}

/** El indicador del destino activo se desliza de un destino a otro (layout: solo transform). */
const deslizar = { type: 'tween', duration: 0.24, ease: EASE_SALIDA } as const;

/**
 * Navegacion lateral (escritorio). El destino activo va sobre la capa elevada con una barra
 * cian a la izquierda; la barra se desliza al cambiar de pantalla.
 */
export function NavLateral({
  items,
  grupo = 'lateral',
}: {
  items: ItemNavegacion[];
  grupo?: string;
}) {
  return (
    <nav aria-label="Principal" className="flex flex-col gap-1">
      {items.map(({ a, texto, icono: Icono, cuenta }) => (
        <NavLink
          key={a}
          to={a}
          end={a === '/'}
          className={({ isActive }) =>
            cx(
              'relative flex min-h-11 items-center gap-3 rounded-control px-3 font-medium',
              isActive ? 'text-texto' : 'text-texto-2 hover:bg-texto/6 hover:text-texto',
            )
          }
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <m.span
                  layoutId={`${grupo}-activo`}
                  transition={deslizar}
                  aria-hidden
                  className="absolute inset-0 rounded-control border border-borde bg-elevada"
                >
                  <span className="absolute top-2.5 bottom-2.5 left-0 w-0.5 rounded-full bg-acento" />
                </m.span>
              )}
              <Icono aria-hidden className="relative size-5" strokeWidth={isActive ? 2.3 : 2} />
              <span className="relative flex-1">{texto}</span>
              {cuenta !== undefined && <ContadorNav cuenta={cuenta} className="relative" />}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

/**
 * Navegacion inferior (movil): capa flotante con desenfoque, fija abajo. El activo lleva el
 * icono sobre una pastilla y una linea cian arriba, que se desliza entre destinos.
 */
export function NavInferior({
  items,
  grupo = 'inferior',
  className,
}: {
  items: ItemNavegacion[];
  grupo?: string;
  className?: string;
}) {
  return (
    <nav
      aria-label="Principal"
      className={cx(
        'capa-flotante border-t border-borde pb-[env(safe-area-inset-bottom)]',
        className,
      )}
    >
      <ul className="mx-auto flex max-w-md">
        {items.map(({ a, texto, icono: Icono, cuenta }) => (
          <li key={a} className="flex-1">
            <NavLink
              to={a}
              end={a === '/'}
              className={({ isActive }) =>
                cx(
                  'se-presiona relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[12px] font-medium',
                  isActive ? 'text-texto' : 'text-texto-2',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <m.span
                      layoutId={`${grupo}-activo`}
                      transition={deslizar}
                      aria-hidden
                      className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-acento"
                    />
                  )}
                  <span
                    className={cx(
                      'relative flex h-7 w-12 items-center justify-center rounded-full',
                      isActive && 'bg-acento/15 text-acento',
                    )}
                  >
                    <Icono aria-hidden className="size-5" strokeWidth={isActive ? 2.4 : 2} />
                    {cuenta !== undefined && (
                      <ContadorNav cuenta={cuenta} className="absolute -top-1.5 -right-0.5" />
                    )}
                  </span>
                  {texto}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Quien esta en la sesion, con su boton de salir (pie de la navegacion lateral). */
/** Quien tiene la sesion, con enlace a «Mi cuenta», y el boton para salir. */
export function Persona({ usuario, onSalir }: { usuario: PerfilUsuario; onSalir: () => void }) {
  return (
    <div className="flex items-center gap-1 border-t border-borde pt-4">
      <Link
        to="/mi-cuenta"
        className="flex min-w-0 flex-1 items-center gap-3 rounded-control p-1 hover:bg-texto/6"
      >
        <span
          aria-hidden
          className="flex size-9 shrink-0 items-center justify-center rounded-full border border-borde-fuerte bg-elevada font-cifra text-[12px] font-semibold"
        >
          {iniciales(usuario)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-medium">{nombre(usuario)}</span>
          <span className="block truncate text-[12px] text-texto-2">{usuario.email}</span>
          <span className="sr-only">, mi cuenta</span>
        </span>
      </Link>
      <BotonSalir onSalir={onSalir} />
    </div>
  );
}

/** «Mi cuenta» en la barra superior del celular (en escritorio esta en Persona). */
export function BotonMiCuenta({ className }: { className?: string }) {
  return (
    <Link
      to="/mi-cuenta"
      aria-label="Mi cuenta"
      title="Mi cuenta"
      className={cx(
        'se-presiona inline-flex size-11 items-center justify-center rounded-control text-texto-2 hover:bg-texto/8 hover:text-texto',
        className,
      )}
    >
      <CircleUserRound aria-hidden className="size-5" />
    </Link>
  );
}

export function BotonSalir({ onSalir, className }: { onSalir: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onSalir}
      aria-label="Salir"
      title="Salir"
      className={cx(
        'se-presiona inline-flex size-11 items-center justify-center rounded-control text-texto-2 hover:bg-texto/8 hover:text-texto',
        className,
      )}
    >
      <LogOut aria-hidden className="size-5" />
    </button>
  );
}
