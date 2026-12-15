/**
 * Las pantallas, cada una en su propio pedazo de JavaScript (division por ruta). En un celular
 * barato con datos moviles cada 50 kB comprimidos son un segundo: quien abre /entrar no tiene
 * por que bajar el padron, la galeria o el formulario de tramites.
 *
 * Lo que va en el paquete principal: el login (/entrar, lo primero que ve casi todo el mundo),
 * el marco (fondo, marca, navegacion, pie) y la sesion. Lo demas se carga al entrar a su ruta,
 * y la de la ruta con que se abre la app se pide apenas arranca (`precargarRuta`), en paralelo
 * con la recuperacion de la sesion: asi la espera extra de la red no se suma.
 */
import { lazy, type ComponentType } from 'react';
import { matchPath } from 'react-router-dom';

type Cargador = () => Promise<{ default: ComponentType }>;

/** Una pantalla con export con nombre, como componente perezoso y con su cargador a mano. */
function pantalla<M>(cargar: () => Promise<M>, nombre: keyof M) {
  const cargador: Cargador = () =>
    cargar().then((m) => ({ default: m[nombre] as unknown as ComponentType }));
  return { Componente: lazy(cargador), cargador };
}

export const PANTALLAS = {
  inicio: pantalla(() => import('./pantallas/Inicio'), 'Inicio'),
  cartelera: pantalla(() => import('./pantallas/Cartelera'), 'Cartelera'),
  eventoNuevo: pantalla(() => import('./pantallas/EventoNuevo'), 'EventoNuevo'),
  evento: pantalla(() => import('./pantallas/Evento'), 'Evento'),
  tramites: pantalla(() => import('./pantallas/Tramites'), 'Tramites'),
  tramiteNuevo: pantalla(() => import('./pantallas/TramiteNuevo'), 'TramiteNuevo'),
  tramite: pantalla(() => import('./pantallas/Tramite'), 'Tramite'),
  bandeja: pantalla(() => import('./pantallas/Bandeja'), 'Bandeja'),
  bandejaDetalle: pantalla(() => import('./pantallas/BandejaDetalle'), 'BandejaDetalle'),
  padron: pantalla(() => import('./pantallas/Padron'), 'Padron'),
  usuarios: pantalla(() => import('./pantallas/Usuarios'), 'Usuarios'),
  periodos: pantalla(() => import('./pantallas/Periodos'), 'Periodos'),
  miCuenta: pantalla(() => import('./pantallas/MiCuenta'), 'MiCuenta'),
  correo: pantalla(() => import('./pantallas/Correo'), 'Correo'),
  primeraContrasena: pantalla(() => import('./pantallas/PrimeraContrasena'), 'PrimeraContrasena'),
  registro: pantalla(() => import('./pantallas/Registro'), 'Registro'),
  recuperar: pantalla(() => import('./pantallas/Recuperar'), 'Recuperar'),
  galeria: pantalla(() => import('./pantallas/Galeria'), 'Galeria'),
  noEncontrada: pantalla(() => import('./pantallas/NoEncontrada'), 'NoEncontrada'),
} as const;

export type NombrePantalla = keyof typeof PANTALLAS;

/** El titulo de la pestaña de cada pantalla, con las palabras del glosario (skill convoca-ui). */
const TITULOS: Record<NombrePantalla | 'entrar', string> = {
  entrar: 'Entrar',
  inicio: 'Inicio',
  cartelera: 'Cartelera',
  eventoNuevo: 'Publicar evento',
  evento: 'Evento',
  tramites: 'Mis trámites',
  tramiteNuevo: 'Nuevo trámite',
  tramite: 'Trámite',
  bandeja: 'Bandeja',
  bandejaDetalle: 'Trámite por firmar',
  padron: 'Padrón',
  usuarios: 'Cuentas',
  periodos: 'Periodos',
  miCuenta: 'Mi cuenta',
  correo: 'Correo',
  primeraContrasena: 'Elige tu contraseña',
  registro: 'Crear cuenta',
  recuperar: 'Recuperar contraseña',
  galeria: 'Galería',
  noEncontrada: 'Página no encontrada',
};

/** Cada ruta con su pantalla, en el orden en que se buscan (la primera que calza gana). */
export const RUTAS: readonly { ruta: string; pantalla: NombrePantalla; publica?: boolean }[] = [
  { ruta: '/registro', pantalla: 'registro', publica: true },
  { ruta: '/recuperar', pantalla: 'recuperar', publica: true },
  { ruta: '/ui', pantalla: 'galeria', publica: true },
  { ruta: '/', pantalla: 'inicio' },
  { ruta: '/cartelera', pantalla: 'cartelera' },
  { ruta: '/eventos/nuevo', pantalla: 'eventoNuevo' },
  { ruta: '/eventos/:id', pantalla: 'evento' },
  { ruta: '/tramites', pantalla: 'tramites' },
  { ruta: '/tramites/nuevo', pantalla: 'tramiteNuevo' },
  { ruta: '/tramites/:id', pantalla: 'tramite' },
  { ruta: '/bandeja', pantalla: 'bandeja' },
  { ruta: '/bandeja/:id', pantalla: 'bandejaDetalle' },
  { ruta: '/admin/padron', pantalla: 'padron' },
  { ruta: '/admin/usuarios', pantalla: 'usuarios' },
  { ruta: '/admin/periodos', pantalla: 'periodos' },
  { ruta: '/mi-cuenta', pantalla: 'miCuenta' },
  { ruta: '/admin/correo', pantalla: 'correo' },
];

/** «Bandeja · Convoca»: el titulo de la pestaña para esta ruta. */
export function tituloDeRuta(pathname: string): string {
  const pantalla =
    pathname === '/entrar'
      ? 'entrar'
      : (RUTAS.find((r) => matchPath(r.ruta, pathname))?.pantalla ?? 'noEncontrada');
  return `${TITULOS[pantalla]} · Convoca`;
}

/** Pide ya el JavaScript de la pantalla de esta ruta (sin esperar a que se dibuje). */
export function precargarRuta(pathname: string): void {
  if (pathname === '/entrar') return; // va en el paquete principal
  const ruta = RUTAS.find((r) => matchPath(r.ruta, pathname));
  void PANTALLAS[ruta?.pantalla ?? 'noEncontrada'].cargador().catch(() => undefined);
}
