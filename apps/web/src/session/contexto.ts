import { createContext } from 'react';
import type { Login, PerfilUsuario } from '@convoca/compartido';

export interface ContextoSesion {
  usuario: PerfilUsuario | null;
  cargando: boolean;
  iniciar: (credenciales: Login) => Promise<void>;
  cerrar: () => Promise<void>;
}

export const SesionContext = createContext<ContextoSesion | null>(null);
