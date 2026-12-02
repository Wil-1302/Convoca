/**
 * Cliente HTTP de la web. El access token vive solo en memoria (nunca en localStorage); el
 * refresh viaja en una cookie httpOnly SameSite=Strict que la API pone en /api/auth, y el
 * proxy de Vite deja todo en el mismo origen. Un 401 dispara una sola renovacion
 * compartida y reintenta una vez.
 */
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
    throw new ErrorApi(401, 'SESION_INVALIDA', 'Entra con tu cuenta para continuar');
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
      'Recibimos una respuesta que no esperábamos. Inténtalo de nuevo.',
    );
  }
  if (esObjeto(cuerpo) && 'error' in cuerpo && esObjeto(cuerpo.error)) {
    const error = cuerpo.error as RespuestaError['error'];
    return new ErrorApi(respuesta.status, error.codigo, error.mensaje, error.detalles);
  }
  return new ErrorApi(respuesta.status, 'ERROR_HTTP', 'No pudimos completar lo que pediste.');
}

/** Hace la peticion con el token; ante un 401 renueva una vez y reintenta. */
async function pedir(ruta: string, opciones: RequestInit): Promise<Response> {
  const ejecutar = () => {
    const cabeceras = new Headers(opciones.headers);
    if (typeof opciones.body === 'string' && !cabeceras.has('Content-Type'))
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
  return respuesta;
}

export async function api<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const respuesta = await pedir(ruta, opciones);
  const cuerpo: Respuesta<T> = (await respuesta.json()) as Respuesta<T>;
  if (!('data' in cuerpo))
    throw new ErrorApi(
      respuesta.status,
      'RESPUESTA_INVALIDA',
      'Recibimos una respuesta que no esperábamos. Inténtalo de nuevo.',
    );
  return cuerpo.data;
}

/** Un archivo (no JSON), con la misma sesion: para descargar adjuntos. */
export async function apiArchivo(ruta: string): Promise<Blob> {
  return (await pedir(ruta, {})).blob();
}

export const json = (metodo: string, cuerpo?: unknown): RequestInit => ({
  method: metodo,
  ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }),
});
