import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useSesion } from '../session/useSesion';
import { Bloque, Cargando } from '../ui/Esqueleto';

/** Pantalla completa mientras se recupera la sesion (un esqueleto del marco, no un spinner). */
function MarcoCargando() {
  return (
    <Cargando etiqueta="Recuperando tu sesión">
      <div className="flex min-h-dvh flex-col gap-4 p-4 md:p-8">
        <Bloque className="h-8 w-36" />
        <Bloque className="h-6 w-2/3 max-w-md" />
        <Bloque className="h-28 w-full max-w-3xl" />
        <Bloque className="h-28 w-full max-w-3xl" />
      </div>
    </Cargando>
  );
}

/** Solo con sesion: si no hay, a /entrar recordando a donde iba. */
export function ConSesion({ children }: { children: ReactNode }) {
  const { usuario, cargando } = useSesion();
  const ubicacion = useLocation();
  if (cargando) return <MarcoCargando />;
  if (!usuario) {
    const destino = ubicacion.pathname + ubicacion.search;
    return <Navigate to={`/entrar?volver=${encodeURIComponent(destino)}`} replace />;
  }
  return children;
}
