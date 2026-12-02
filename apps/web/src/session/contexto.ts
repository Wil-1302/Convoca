import { createContext } from 'react';
import type { Login, PerfilUsuario, RolUsuario } from '@convoca/compartido';

export interface ContextoSesion {
  usuario: PerfilUsuario | null;
  cargando: boolean;
  iniciar: (credenciales: Login) => Promise<void>;
  cerrar: () => Promise<void>;
  /** Tiene vigente alguno de estos roles. */
  tieneRol: (...roles: RolUsuario[]) => boolean;
}

export const SesionContext = createContext<ContextoSesion | null>(null);
