import { Route, Routes } from 'react-router-dom';
import { ConSesion } from './layout/Rutas';
import { Marco } from './layout/Marco';
import { Bandeja } from './pantallas/Bandeja';
import { BandejaDetalle } from './pantallas/BandejaDetalle';
import { Cartelera } from './pantallas/Cartelera';
import { Entrar } from './pantallas/Entrar';
import { Evento } from './pantallas/Evento';
import { EventoNuevo } from './pantallas/EventoNuevo';
import { Galeria } from './pantallas/Galeria';
import { Inicio } from './pantallas/Inicio';
import { NoEncontrada } from './pantallas/NoEncontrada';
import { Tramite } from './pantallas/Tramite';
import { TramiteNuevo } from './pantallas/TramiteNuevo';
import { Tramites } from './pantallas/Tramites';
import { Padron } from './pantallas/Padron';
import { Periodos } from './pantallas/Periodos';
import { Recuperar } from './pantallas/Recuperar';
import { Registro } from './pantallas/Registro';
import { Usuarios } from './pantallas/Usuarios';

export function Aplicacion() {
  return (
    <Routes>
      <Route path="/entrar" element={<Entrar />} />
      <Route path="/registro" element={<Registro />} />
      <Route path="/recuperar" element={<Recuperar />} />
      <Route path="/ui" element={<Galeria />} />
      <Route
        element={
          <ConSesion>
            <Marco />
          </ConSesion>
        }
      >
        <Route path="/" element={<Inicio />} />
        <Route path="/cartelera" element={<Cartelera />} />
        <Route path="/eventos/nuevo" element={<EventoNuevo />} />
        <Route path="/eventos/:id" element={<Evento />} />
        <Route path="/tramites" element={<Tramites />} />
        <Route path="/tramites/nuevo" element={<TramiteNuevo />} />
        <Route path="/tramites/:id" element={<Tramite />} />
        <Route path="/bandeja" element={<Bandeja />} />
        <Route path="/bandeja/:id" element={<BandejaDetalle />} />
        <Route path="/admin/padron" element={<Padron />} />
        <Route path="/admin/usuarios" element={<Usuarios />} />
        <Route path="/admin/periodos" element={<Periodos />} />
        <Route path="*" element={<NoEncontrada />} />
      </Route>
    </Routes>
  );
}
