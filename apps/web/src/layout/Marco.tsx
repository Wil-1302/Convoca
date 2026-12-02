import { LogOut } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { useSesion } from '../session/useSesion';
import { cx } from '../ui/cx';
import { iniciales, nombre } from '../utils/formato';
import { Campana } from './Campana';
import { Logo } from './Logo';
import { NAVEGACION } from './navegacion';

/**
 * Marco de la app. Movil (primero): barra superior con logo y campana, y navegacion
 * inferior fija. Escritorio (md+): barra lateral con la navegacion y la persona, y la
 * campana arriba a la derecha.
 */
export function Marco() {
  const { usuario, cerrar, tieneRol } = useSesion();
  const items = NAVEGACION.filter((i) => !i.roles || tieneRol(...i.roles));

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[248px_1fr]">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-papel focus:px-3 focus:py-2"
      >
        Saltar al contenido
      </a>

      {/* Lateral (escritorio) */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-tinta/12 px-4 py-5 md:flex">
        <Logo />
        <nav aria-label="Principal" className="mt-8 flex flex-col gap-1">
          {items.map(({ a, texto, icono: Icono }) => (
            <NavLink
              key={a}
              to={a}
              end={a === '/'}
              className={({ isActive }) =>
                cx(
                  'flex min-h-11 items-center gap-3 rounded-control border px-3 font-medium',
                  isActive
                    ? 'border-tinta/15 bg-papel text-tinta'
                    : 'border-transparent text-tinta/75 hover:bg-tinta/5 hover:text-tinta',
                )
              }
            >
              <Icono aria-hidden className="size-5" />
              {texto}
            </NavLink>
          ))}
        </nav>
        {usuario && (
          <div className="mt-auto flex items-center gap-3 border-t border-tinta/12 pt-4">
            <span
              aria-hidden
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-tinta text-[13px] font-semibold text-papel"
            >
              {iniciales(usuario)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium">{nombre(usuario)}</p>
              <p className="truncate text-[12px] text-tinta/70">{usuario.email}</p>
            </div>
            <button
              type="button"
              onClick={() => void cerrar()}
              aria-label="Salir"
              title="Salir"
              className="inline-flex size-11 items-center justify-center rounded-control text-tinta/70 hover:bg-tinta/6 hover:text-tinta"
            >
              <LogOut aria-hidden className="size-5" />
            </button>
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-col">
        {/* Barra superior */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-tinta/12 bg-superficie px-3 md:justify-end md:px-8">
          <Logo className="md:hidden" />
          <div className="flex items-center gap-1">
            <Campana />
            <button
              type="button"
              onClick={() => void cerrar()}
              aria-label="Salir"
              className="inline-flex size-11 items-center justify-center rounded-control text-tinta/70 hover:bg-tinta/6 md:hidden"
            >
              <LogOut aria-hidden className="size-5" />
            </button>
          </div>
        </header>

        <main
          id="contenido"
          className="mx-auto w-full max-w-5xl flex-1 px-3 pt-4 pb-28 sm:px-6 md:px-8 md:pt-6 md:pb-12"
        >
          <Outlet />
        </main>
      </div>

      {/* Inferior (movil) */}
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-tinta/12 bg-superficie pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="mx-auto flex max-w-md">
          {items.map(({ a, texto, icono: Icono }) => (
            <li key={a} className="flex-1">
              <NavLink
                to={a}
                end={a === '/'}
                className={({ isActive }) =>
                  cx(
                    'flex min-h-14 flex-col items-center justify-center gap-0.5 text-[12px] font-medium',
                    isActive ? 'text-tinta' : 'text-tinta/70',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={cx(
                        'flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-150',
                        isActive && 'bg-tinta/10',
                      )}
                    >
                      <Icono aria-hidden className="size-5" strokeWidth={isActive ? 2.4 : 2} />
                    </span>
                    {texto}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
