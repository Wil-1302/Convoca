import { ESCUELA } from '@convoca/compartido';
import { LazyMotion, m } from 'motion/react';
import { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useSesion } from '../session/useSesion';
import { cx } from '../ui/cx';
import { variantesPagina } from '../ui/movimiento';
import { PantallaCargando } from '../ui/PantallaCargando';
import { Campana } from './Campana';
import { Fondo } from './Fondo';
import { LimiteDeError } from './LimiteDeError';
import { Marca } from './Marca';
import { BotonMiCuenta, BotonSalir, NavInferior, NavLateral, Persona } from './Navegacion';
import { NAVEGACION, ROLES_FIRMANTES } from './navegacion';
import { useCuentasPendientes, usePendientes } from '../api/consultas';
import { Pie } from './Pie';

/** El indicador que se desliza en la navegacion (layoutId) llega aparte: ver main.tsx. */
const cargarLayout = () => import('../ui/funciones-movimiento').then((r) => r.default);

/**
 * Marco de toda la app (ver la skill convoca-ui, "Estructura comun"):
 * - Fondo fijo de tinta con la reticula en paralaje.
 * - Movil (primero): barra superior flotante con la marca y la campana, y navegacion
 *   inferior flotante. Escritorio (md+): barra lateral translucida con la marca, la
 *   navegacion y la persona; arriba, el nombre completo de la escuela y la campana.
 * - Cada pantalla entra con MOVIMIENTO.pagina (sin salida: nada hace esperar).
 * - Pie con los datos de la EFPISC.
 */
export function Marco() {
  const { usuario, cerrar, tieneRol } = useSesion();
  const firma = tieneRol(...ROLES_FIRMANTES);
  const pendientes = usePendientes(firma);
  // Cuentas pedidas sin correo que esperan al ADMIN.
  const porAprobar = useCuentasPendientes(tieneRol('ADMIN'));
  const items = NAVEGACION.filter((i) => !i.roles || tieneRol(...i.roles)).map((i) =>
    i.a === '/bandeja' && pendientes.data
      ? { ...i, cuenta: pendientes.data.solicitudes }
      : i.a === '/admin/usuarios' && porAprobar.data
        ? { ...i, cuenta: porAprobar.data.length }
        : i,
  );
  const { pathname } = useLocation();
  const salir = () => void cerrar();

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[264px_1fr]">
      <Fondo />
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-elevada focus:px-3 focus:py-2"
      >
        Saltar al contenido
      </a>

      {/* Lateral (escritorio): capa 1, sin desenfoque (nada pasa por debajo). */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 border-r border-borde bg-superficie px-4 py-5 md:flex">
        <Marca />
        <LazyMotion features={cargarLayout}>
          <NavLateral items={items} />
        </LazyMotion>
        {usuario && (
          <div className="mt-auto">
            <Persona usuario={usuario} onSalir={salir} />
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-col">
        {/* Barra superior: capa flotante (el contenido pasa por debajo, desenfocado). */}
        <header className="capa-flotante sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-borde px-3 md:px-8">
          <Marca className="md:hidden" />
          <p className="hidden min-w-0 flex-col leading-tight md:flex">
            <span className="truncate text-[13px] font-medium">{ESCUELA.nombre}</span>
            <span className="truncate text-[12px] text-texto-2">
              {ESCUELA.facultad} · {ESCUELA.universidad}
            </span>
          </p>
          <div className="flex shrink-0 items-center gap-1">
            <Campana />
            <BotonMiCuenta className="md:hidden" />
            <BotonSalir onSalir={salir} className="md:hidden" />
          </div>
        </header>

        <main
          id="contenido"
          className={cx(
            'mx-auto w-full flex-1 px-3 pt-4 pb-10 sm:px-6 md:px-8 md:pt-6',
            pathname === '/' ? 'max-w-6xl overflow-x-clip' : 'max-w-5xl',
          )}
        >
          <m.div key={pathname} {...variantesPagina}>
            {/* El JS de cada pantalla llega aparte (rutas.ts): mientras, su esqueleto. */}
            <LimiteDeError reiniciarCon={pathname}>
              <Suspense fallback={<PantallaCargando />}>
                <Outlet />
              </Suspense>
            </LimiteDeError>
          </m.div>
        </main>

        <Pie className="mx-auto w-full max-w-6xl px-3 pb-28 sm:px-6 md:px-8 md:pb-8" />
      </div>

      <LazyMotion features={cargarLayout}>
        <NavInferior
          items={items.filter((i) => !i.soloLateral)}
          className="fixed inset-x-0 bottom-0 z-30 md:hidden"
        />
      </LazyMotion>
    </div>
  );
}
