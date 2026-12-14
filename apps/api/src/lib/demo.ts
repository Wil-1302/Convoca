import { env } from '../config/env.js';
import { AppError } from './app-error.js';

/** true en la version de demostracion (CONVOCA_DEMO=true). */
export const esDemo = (): boolean => env.CONVOCA_DEMO;

/**
 * Corta lo que la demo no hace (crear cuentas, recuperar contrasenas, cargar el padron real):
 * 403 CERRADO_EN_DEMO con el mensaje dado. Fuera de la demo no hace nada.
 */
export function cerradoEnDemo(mensaje: string): void {
  if (env.CONVOCA_DEMO) throw new AppError(403, 'CERRADO_EN_DEMO', mensaje);
}
