import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useSesion } from '../session/useSesion';
import { PantallaCargando } from '../ui/PantallaCargando';

/** Solo con sesion: si no hay, a /entrar recordando a donde iba. */
export function ConSesion({ children }: { children: ReactNode }) {
  const { usuario, cargando } = useSesion();
  const ubicacion = useLocation();
  // Mientras se recupera la sesion, un esqueleto de pantalla completa (nunca un spinner).
  if (cargando) return <PantallaCargando completa />;
  if (!usuario) {
    const destino = ubicacion.pathname + ubicacion.search;
    return <Navigate to={`/entrar?volver=${encodeURIComponent(destino)}`} replace />;
  }
  return children;
}
