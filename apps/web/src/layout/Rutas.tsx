import { Suspense, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { PANTALLAS } from '../rutas';
import { useSesion } from '../session/useSesion';
import { PantallaCargando } from '../ui/PantallaCargando';

const PrimeraContrasena = PANTALLAS.primeraContrasena.Componente;

/**
 * Solo con sesion: si no hay, a /entrar recordando a donde iba. Con la contrasena que asigno
 * la administracion, primero se cambia (la ruta pedida se abre despues, la misma URL).
 */
export function ConSesion({ children }: { children: ReactNode }) {
  const { usuario, cargando } = useSesion();
  const ubicacion = useLocation();
  // Mientras se recupera la sesion, un esqueleto de pantalla completa (nunca un spinner).
  if (cargando) return <PantallaCargando completa />;
  if (!usuario) {
    const destino = ubicacion.pathname + ubicacion.search;
    return <Navigate to={`/entrar?volver=${encodeURIComponent(destino)}`} replace />;
  }
  if (usuario.debeCambiarContrasena) {
    return (
      <Suspense fallback={<PantallaCargando completa />}>
        <PrimeraContrasena />
      </Suspense>
    );
  }
  return children;
}
