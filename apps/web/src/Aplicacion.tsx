import { Route, Routes } from 'react-router-dom';
import { ConSesion } from './layout/Rutas';
import { Marco } from './layout/Marco';
import { Entrar } from './pantallas/Entrar';
import { Galeria } from './pantallas/Galeria';
import { NoEncontrada } from './pantallas/NoEncontrada';

export function Aplicacion() {
  return (
    <Routes>
      <Route path="/entrar" element={<Entrar />} />
      <Route path="/ui" element={<Galeria />} />
      <Route
        element={
          <ConSesion>
            <Marco />
          </ConSesion>
        }
      >
        <Route path="/" element={<NoEncontrada />} />
        <Route path="*" element={<NoEncontrada />} />
      </Route>
    </Routes>
  );
}
