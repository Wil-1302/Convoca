import type { Respuesta, RespuestaError } from '@convoca/compartido';

let accessToken: string | null = null;
let renovarEnCurso: Promise<boolean> | null = null;
let alExpirar: (() => void) | null = null;

export function fijarAccessToken(token: string | null): void {
  accessToken = token;
}

export function alPerderSesion(callback: () => void): void {
  alExpirar = callback;
}

export class ErrorApi extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    mensaje: string,
    readonly detalles?: unknown,
  ) {
    super(mensaje);
    this.name = 'ErrorApi';
  }
}

async function renovarAccessToken(): Promise<boolean> {
  if (!renovarEnCurso) {
    renovarEnCurso = fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    })
      .then(async (respuesta) => {
        if (!respuesta.ok) return false;
        const cuerpo: unknown = await respuesta.json();
        if (
          !esObjeto(cuerpo) ||
          !esObjeto(cuerpo.data) ||
          typeof cuerpo.data.accessToken !== 'string'
        ) {
          return false;
        }
        accessToken = cuerpo.data.accessToken;
        return true;
      })
      .catch(() => false)
      .finally(() => {
        renovarEnCurso = null;
      });
  }
  return renovarEnCurso;
}

/** Recupera una sesión al iniciar la app; comparte la misma renovación entre efectos concurrentes. */
export async function recuperarSesion(): Promise<void> {
  if (!(await renovarAccessToken())) {
    throw new ErrorApi(401, 'SESION_INVALIDA', 'Inicia sesión para continuar');
  }
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

async function decodificarError(respuesta: Response): Promise<ErrorApi> {
  let cuerpo: unknown;
  try {
    cuerpo = await respuesta.json();
  } catch {
    return new ErrorApi(
      respuesta.status,
      'RESPUESTA_INVALIDA',
      'No se pudo leer la respuesta del servidor',
    );
  }
  if (esObjeto(cuerpo) && 'error' in cuerpo && esObjeto(cuerpo.error)) {
    const error = cuerpo.error as RespuestaError['error'];
    return new ErrorApi(respuesta.status, error.codigo, error.mensaje, error.detalles);
  }
  return new ErrorApi(respuesta.status, 'ERROR_HTTP', 'La solicitud no pudo completarse');
}

export async function api<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const ejecutar = () => {
    const cabeceras = new Headers(opciones.headers);
    if (opciones.body && !cabeceras.has('Content-Type'))
      cabeceras.set('Content-Type', 'application/json');
    if (accessToken) cabeceras.set('Authorization', `Bearer ${accessToken}`);
    return fetch(`/api${ruta}`, { ...opciones, headers: cabeceras, credentials: 'include' });
  };

  let respuesta = await ejecutar();
  if (
    respuesta.status === 401 &&
    ruta !== '/auth/login' &&
    ruta !== '/auth/refresh' &&
    ruta !== '/auth/logout'
  ) {
    const renovado = await renovarAccessToken();
    if (renovado) {
      respuesta = await ejecutar();
      if (respuesta.status === 401) {
        accessToken = null;
        alExpirar?.();
      }
    } else {
      accessToken = null;
      alExpirar?.();
    }
  }
  if (!respuesta.ok) throw await decodificarError(respuesta);
  const cuerpo: Respuesta<T> = (await respuesta.json()) as Respuesta<T>;
  if (!('data' in cuerpo))
    throw new ErrorApi(
      respuesta.status,
      'RESPUESTA_INVALIDA',
      'La API devolvió una respuesta inesperada',
    );
  return cuerpo.data;
}

export const json = (metodo: string, cuerpo?: unknown): RequestInit => ({
  method: metodo,
  ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }),
});
