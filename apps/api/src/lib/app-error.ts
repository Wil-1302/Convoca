import type { CodigoError } from '@convoca/compartido';

/**
 * Error de dominio esperado. Es la unica forma de comunicar un fallo al cliente:
 * middleware/error.ts lo traduce a { error: { codigo, mensaje } } con su status HTTP.
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly codigo: CodigoError,
    mensaje: string,
    public readonly detalles?: unknown,
  ) {
    super(mensaje);
    this.name = 'AppError';
  }

  static solicitudInvalida(mensaje: string, detalles?: unknown): AppError {
    return new AppError(400, 'SOLICITUD_INVALIDA', mensaje, detalles);
  }

  static noAutenticado(mensaje = 'Entra con tu cuenta para continuar'): AppError {
    return new AppError(401, 'NO_AUTENTICADO', mensaje);
  }

  static prohibido(mensaje = 'No tienes permiso para hacer esto'): AppError {
    return new AppError(403, 'PROHIBIDO', mensaje);
  }

  static noEncontrado(mensaje = 'No encontramos lo que buscas'): AppError {
    return new AppError(404, 'NO_ENCONTRADO', mensaje);
  }

  static conflicto(mensaje: string): AppError {
    return new AppError(409, 'CONFLICTO', mensaje);
  }
}
