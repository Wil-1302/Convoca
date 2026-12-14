/**
 * Mensajes de error en lenguaje humano. La API ya responde en espanol, pero algunos
 * mensajes nombran campos o estados internos: esos se reescriben por codigo. Nunca se
 * muestra un numero de estado HTTP.
 */
import { ErrorApi } from '../api/cliente';

const POR_CODIGO: Record<string, string> = {
  CREDENCIALES_INVALIDAS:
    'Ese correo y esa contraseña no coinciden. Revísalos e inténtalo otra vez.',
  SESION_INVALIDA: 'Tu sesión terminó. Vuelve a entrar para continuar.',
  TOKEN_VENCIDO: 'Tu sesión terminó. Vuelve a entrar para continuar.',
  NO_AUTENTICADO: 'Entra con tu cuenta para continuar.',
  DEMASIADAS_PETICIONES: 'Fueron muchos intentos seguidos. Espera un minuto y vuelve a probar.',
  ESTADO_NO_EDITABLE: 'Esta solicitud ya no se puede cambiar: está en revisión.',
  TRANSICION_INVALIDA:
    'Esta solicitud cambió de estado mientras la veías. Recarga para ver cómo está.',
  YA_DECIDIDA: 'Ya registraste tu decisión en esta solicitud.',
  YA_INSCRITO: 'Ya estás inscrito en este evento.',
  INSCRIPCION_CERRADA: 'La inscripción a este evento ya cerró.',
  YA_PARTICIPA: 'Esa persona ya está en la solicitud.',
  TRAMITE_INDIVIDUAL: 'Este trámite es individual: no admite más participantes.',
  TIPO_NO_ADMITIDO: 'Sube un PDF o una imagen PNG o JPG.',
  TIPO_NO_COINCIDE:
    'Ese archivo no es lo que dice su extensión. Vuelve a guardarlo como PDF, PNG o JPG y súbelo otra vez.',
  ARCHIVO_VACIO: 'Ese archivo está vacío.',
  CADENA_VACIA: 'Este trámite todavía no tiene quién lo apruebe. Avísale a la dirección.',
};

const POR_ESTADO: Record<number, string> = {
  403: 'No tienes permiso para hacer esto.',
  404: 'No encontramos lo que buscas. Puede que ya no exista o que no tengas acceso.',
  413: 'El archivo es demasiado grande.',
};

/**
 * Codigos cuyo mensaje de la API ya esta escrito para la persona (y trae el dato que importa:
 * cuantos intentos quedan, cuanto esperar, el limite del archivo): se muestra tal cual.
 */
const MENSAJE_DE_LA_API = new Set([
  'FUERA_DEL_PADRON',
  'YA_REGISTRADO',
  'CODIGO_INCORRECTO',
  'CODIGO_INVALIDO',
  'CODIGO_VENCIDO',
  'CODIGO_AGOTADO',
  'ESPERA_REENVIO',
  'DEMASIADOS_CODIGOS',
  'CORREO_NO_ENVIADO',
  'ARCHIVO_INVALIDO',
  'ARCHIVO_DEMASIADO_GRANDE',
  'PADRON_CON_CONFLICTOS',
]);

export function mensajeDeError(error: unknown): string {
  if (error instanceof ErrorApi) {
    if (MENSAJE_DE_LA_API.has(error.codigo)) return error.message;
    const porCodigo = POR_CODIGO[error.codigo];
    if (porCodigo) return porCodigo;
    if (error.status >= 500) return 'Algo falló de nuestro lado. Inténtalo de nuevo en un momento.';
    const porEstado = POR_ESTADO[error.status];
    if (porEstado) return porEstado;
    return error.message;
  }
  return 'No pudimos conectarnos con Convoca. Revisa tu conexión e inténtalo otra vez.';
}

/** Errores por campo que manda la API en { detalles: [{ campo, mensaje }] }. */
export function erroresPorCampo(error: unknown): Record<string, string> {
  if (!(error instanceof ErrorApi) || !Array.isArray(error.detalles)) return {};
  const salida: Record<string, string> = {};
  for (const item of error.detalles as unknown[]) {
    if (typeof item !== 'object' || item === null) continue;
    const { campo, mensaje } = item as { campo?: unknown; mensaje?: unknown };
    if (typeof campo === 'string' && typeof mensaje === 'string') {
      salida[campo.replace(/^datos\./, '')] = mensaje;
    }
  }
  return salida;
}

/**
 * Si el JS de una pantalla no llego (sin conexion o una version nueva publicada mientras
 * tanto), el import dinamico falla con alguno de estos mensajes segun el navegador.
 */
const SIN_DESCARGA =
  /dynamically imported module|Importing a module script failed|error loading dynamically|Failed to fetch/i;

export function esFallaDeDescarga(error: unknown): boolean {
  return error instanceof Error && SIN_DESCARGA.test(error.message);
}
