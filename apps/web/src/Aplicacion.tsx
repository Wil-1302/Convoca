import { Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { ConSesion } from './layout/Rutas';
import { Marco } from './layout/Marco';
import { Entrar } from './pantallas/Entrar';
import { PANTALLAS, RUTAS } from './rutas';
import { PantallaCargando } from './ui/PantallaCargando';

const NoEncontrada = PANTALLAS.noEncontrada.Componente;

export function Aplicacion() {
  return (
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
  );
}
