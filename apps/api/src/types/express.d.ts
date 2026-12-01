import type { UsuarioAutenticado } from '../modulos/auth/auth.schema.js';

declare global {
  namespace Express {
    interface Request {
      /** Lo completa middleware/auth.ts. Ausente en rutas publicas. */
      usuario?: UsuarioAutenticado;
    }
  }
}

export {};
