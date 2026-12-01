import { useState, type ReactNode } from 'react';
import type { PerfilUsuario } from '../types';
import { Aviso } from '../components/Feedback';

const rutas = [
  ['/', 'Inicio'],
  ['/eventos', 'Eventos'],
  ['/inscripciones', 'Mis inscripciones'],
  ['/solicitudes', 'Mis solicitudes'],
  ['/nuevo-tramite', 'Nuevo trámite'],
  ['/perfil', 'Mi perfil'],
] as const;

function nombreCompleto(perfil: PerfilUsuario): string {
  return `${perfil.nombres} ${perfil.apellidos}`;
}

export function Marco({
  usuario,
  ruta,
  alCerrar,
  children,
}: {
  usuario: PerfilUsuario;
  ruta: string;
  alCerrar: () => Promise<void>;
  children: ReactNode;
}) {
  const [errorCerrar, setErrorCerrar] = useState('');
  async function cerrarSesion(): Promise<void> {
    setErrorCerrar('');
    try {
      await alCerrar();
    } catch {
      setErrorCerrar(
        'No se pudo cerrar la sesión con el servidor. Comprueba tu conexión e inténtalo de nuevo.',
      );
    }
  }
  return (
    <div className="marco">
      <aside className="barra-lateral">
        <a className="marca" href="/">
          C<span>·</span> Convoca
        </a>
        <p className="sede">EIS · UNDAC</p>
        <nav aria-label="Navegación principal">
          {rutas.map(([href, titulo]) => (
            <a
              key={href}
              className={
                ruta === href || (href !== '/' && ruta.startsWith(`${href}/`)) ? 'nav-activo' : ''
              }
              aria-current={
                ruta === href || (href !== '/' && ruta.startsWith(`${href}/`)) ? 'page' : undefined
              }
              href={href}
            >
              {titulo}
            </a>
          ))}
          {usuario.roles.some(({ rol }) =>
            ['DOCENTE', 'TUTOR', 'DIRECTOR', 'DECANO', 'SECRETARIA', 'ADMIN'].includes(rol),
          ) && (
            <div className="nav-institucional">
              <span>INSTITUCIONAL</span>
              <a
                href="/institucional"
                aria-current={ruta === '/institucional' ? 'page' : undefined}
              >
                Bandeja de trabajo
              </a>
            </div>
          )}
        </nav>
        <div className="usuario-mini">
          <div className="avatar">
            {usuario.nombres.slice(0, 1)}
            {usuario.apellidos.slice(0, 1)}
          </div>
          <div>
            <strong>{nombreCompleto(usuario)}</strong>
            <small>{usuario.roles.map((r) => r.rol).join(' · ') || 'Sin rol vigente'}</small>
          </div>
        </div>
        <button className="salir" onClick={() => void cerrarSesion()} aria-label="Cerrar sesión">
          Cerrar sesión
        </button>
      </aside>
      <main className="contenido">
        <header className="encabezado">
          <div className="marca-movil">
            C<span>·</span> Convoca
          </div>
          <span>Escuela Profesional de Ingeniería de Sistemas</span>
          <span className="avatar avatar-pequeno">
            {usuario.nombres.slice(0, 1)}
            {usuario.apellidos.slice(0, 1)}
          </span>
        </header>
        {errorCerrar && <Aviso texto={errorCerrar} />}
        {children}
      </main>
    </div>
  );
}
