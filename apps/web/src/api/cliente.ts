/**
 * Cliente HTTP de la web. El access token vive solo en memoria (nunca en localStorage); el
 * refresh viaja en una cookie httpOnly SameSite=Strict que la API pone en /api/auth, y el
 * proxy de Vite deja todo en el mismo origen. Un 401 dispara una sola renovacion
 * compartida y reintenta una vez.
 */
import type { PerfilUsuario, Respuesta, RespuestaError } from '@convoca/compartido';

let accessToken: string | null = null;
let renovarEnCurso: Promise<boolean> | null = null;
/** El perfil que llego con la ultima renovacion (la API lo manda junto con el token). */
let perfilRenovado: PerfilUsuario | null = null;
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
        perfilRenovado = esObjeto(cuerpo.data.usuario)
          ? (cuerpo.data.usuario as unknown as PerfilUsuario)
          : null;
        return true;
      })
      .catch(() => false)
      .finally(() => {
        renovarEnCurso = null;
      });
  }
  return renovarEnCurso;
}

/**
 * Recupera una sesión al iniciar la app; comparte la misma renovación entre efectos
 * concurrentes. Devuelve el perfil que vino con la renovación (null si no vino).
 */
export async function recuperarSesion(): Promise<PerfilUsuario | null> {
  if (!(await renovarAccessToken())) {
    throw new ErrorApi(401, 'SESION_INVALIDA', 'Entra con tu cuenta para continuar');
  }
  return perfilRenovado;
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

/** Un envio que fallo antes de llegar a la API (sin conexion, red caida). */
export const esFallaDeRed = (error: unknown): boolean =>
  error instanceof TypeError || (error instanceof ErrorApi && error.status === 0);

/**
 * Sube un archivo como cuerpo y avisa el avance (0 a 1): fetch no sabe contar lo que sube,
 * XMLHttpRequest si. Misma sesion y mismos errores que `api` (un 401 renueva una vez).
 */
export async function subirConProgreso<T>(
  ruta: string,
  archivo: Blob,
  alAvanzar: (fraccion: number) => void,
): Promise<T> {
  const enviar = () =>
    new Promise<{ status: number; texto: string }>((resolver, rechazar) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/api${ruta}`);
      xhr.withCredentials = true;
      xhr.setRequestHeader('Content-Type', archivo.type || 'application/octet-stream');
      if (accessToken) xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) alAvanzar(e.loaded / e.total);
      };
      xhr.onload = () => {
        resolver({ status: xhr.status, texto: xhr.responseText });
      };
      xhr.onerror = () => {
        rechazar(new ErrorApi(0, 'SIN_CONEXION', 'No hay conexión. Inténtalo de nuevo.'));
      };
      xhr.send(archivo);
    });

  let respuesta = await enviar();
  if (respuesta.status === 401 && (await renovarAccessToken())) respuesta = await enviar();
  const leida = new Response(respuesta.texto, { status: respuesta.status });
  if (respuesta.status === 401) {
    accessToken = null;
    alExpirar?.();
  }
  if (!leida.ok) throw await decodificarError(leida);
  alAvanzar(1);
  const cuerpo = (await leida.json()) as Respuesta<T>;
  if (!('data' in cuerpo))
    throw new ErrorApi(
      respuesta.status,
      'RESPUESTA_INVALIDA',
      'Recibimos una respuesta que no esperábamos.',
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
