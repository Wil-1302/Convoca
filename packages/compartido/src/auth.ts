import { z } from 'zod';
import type { RolUsuario } from './enums.js';

export const loginSchema = z.object({
  // Sin validar formato de email: un formato invalido simplemente no existe, y la
  // respuesta debe ser la misma que para cualquier credencial incorrecta.
  email: z.string().trim().toLowerCase().min(1).max(150),
  password: z.string().min(1).max(200),
});

export type Login = z.infer<typeof loginSchema>;

export interface RolVigente {
  rol: RolUsuario;
  vigenteDesde: string; // YYYY-MM-DD
  vigenteHasta: string | null;
}

export interface PerfilUsuario {
  id: number;
  nombres: string;
  apellidos: string;
  email: string;
  codigoAlumno: string | null;
  ciclo: number | null;
  telefono: string | null;
  fotoUrl: string | null;
  roles: RolVigente[];
  /** La contrasena la asigno el admin: hasta cambiarla, la cuenta no puede hacer otra cosa. */
  debeCambiarContrasena: boolean;
}
