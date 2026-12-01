import { ErrorApi } from '../services/api';

export function mensaje(error: unknown): string {
  if (error instanceof ErrorApi) {
    if (error.status === 403) return 'No tienes permiso para realizar esta acción.';
    if (error.status === 404) return 'No encontramos ese recurso.';
    if (error.status === 409)
      return error.message || 'El estado cambió. Actualiza la página e inténtalo de nuevo.';
    if (error.status >= 500) return 'El servicio no está disponible por el momento.';
    return error.message;
  }
  return 'No se pudo conectar con Convoca. Comprueba que la API esté activa.';
}
