import { Suspense, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { FranjaDemo } from './layout/FranjaDemo';
import { ConSesion } from './layout/Rutas';
import { Marco } from './layout/Marco';
import { Entrar } from './pantallas/Entrar';
import { PANTALLAS, RUTAS, tituloDeRuta } from './rutas';
import { PantallaCargando } from './ui/PantallaCargando';

const NoEncontrada = PANTALLAS.noEncontrada.Componente;

export function Aplicacion() {
  const { pathname } = useLocation();
  // Cada pantalla con su titulo de pestaña («Bandeja · Convoca»): se lee en el historial, en
  // las pestañas y es lo primero que anuncia un lector de pantalla al llegar.
  useEffect(() => {
    document.title = tituloDeRuta(pathname);
  }, [pathname]);

  return (
    <>
      <FranjaDemo />
      <Routes>
        <Route path="/entrar" element={<Entrar />} />
        {RUTAS.filter((r) => r.publica).map(({ ruta, pantalla }) => {
          const Pantalla = PANTALLAS[pantalla].Componente;
          return (
            <Route
              key={ruta}
              path={ruta}
              element={
                <Suspense fallback={<PantallaCargando completa />}>
                  <Pantalla />
                </Suspense>
              }
            />
          );
        })}
        <Route
          element={
            <ConSesion>
              <Marco />
            </ConSesion>
          }
        >
          {RUTAS.filter((r) => !r.publica).map(({ ruta, pantalla }) => {
            const Pantalla = PANTALLAS[pantalla].Componente;
            return <Route key={ruta} path={ruta} element={<Pantalla />} />;
          })}
          <Route path="*" element={<NoEncontrada />} />
        </Route>
      </Routes>
    </>
  );
}
