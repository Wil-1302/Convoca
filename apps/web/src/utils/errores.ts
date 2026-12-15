/**
 * Mensajes de error en lenguaje humano: de tú, cortos, sin códigos ni números de estado.
 * Hay uno por cada código de la API (CODIGOS_ERROR de @convoca/compartido): si la API suma un
 * código, esto no compila hasta escribirle su mensaje. `null`: la API ya lo dice bien y trae
 * el dato que importa (cuántos intentos quedan, cuánto esperar, qué archivo falló).
 */
import { esCodigoError, type CodigoError } from '@convoca/compartido';
import { ErrorApi } from '../api/cliente';

const SESION_TERMINADA = 'Tu sesión terminó. Vuelve a entrar para continuar.';
const RECARGA = 'Este trámite cambió mientras lo veías. Recarga la página para ver cómo está.';
const AVISA = 'Algo no cuadra en este trámite. Avísale a la dirección de la escuela.';

export const MENSAJES_ERROR: Record<CodigoError, string | null> = {
  // Generales
  VALIDACION: 'Revisa los datos marcados.',
  JSON_INVALIDO: 'No pudimos leer lo que enviaste. Recarga la página e inténtalo otra vez.',
  CUERPO_DEMASIADO_GRANDE: 'Es demasiado texto para enviarlo de una vez. Acórtalo un poco.',
  ERROR_INTERNO: 'Algo falló de nuestro lado. Inténtalo de nuevo en un momento.',
  NO_ENCONTRADO: 'No encontramos lo que buscas. Puede que ya no exista o que no tengas acceso.',
  NO_AUTENTICADO: 'Entra con tu cuenta para continuar.',
  PROHIBIDO: 'No tienes permiso para hacer esto.',
  CONFLICTO: 'Esto cambió mientras lo veías. Recarga la página e inténtalo otra vez.',
  SOLICITUD_INVALIDA: 'Revisa los datos e inténtalo otra vez.',
  DEMASIADAS_PETICIONES: 'Fueron muchos intentos seguidos. Espera un minuto y vuelve a probar.',
  // Sesión y cuentas
  CREDENCIALES_INVALIDAS:
    'Ese correo y esa contraseña no coinciden. Revísalos e inténtalo otra vez.',
  SESION_INVALIDA: SESION_TERMINADA,
  TOKEN_VENCIDO: SESION_TERMINADA,
  FUERA_DEL_PADRON: null,
  YA_REGISTRADO: null,
  CODIGO_INCORRECTO: null,
  CODIGO_INVALIDO: null,
  CODIGO_VENCIDO: null,
  CODIGO_AGOTADO: null,
  ESPERA_REENVIO: null,
  DEMASIADOS_CODIGOS: null,
  CORREO_NO_ENVIADO: null,
  // La API dice que revisar (cuenta, servidor o remitente).
  CORREO_PRUEBA_FALLIDA: null,
  CORREO_SIN_GUARDAR: 'Guarda los datos del correo antes de enviar la prueba.',
  CUENTA_PENDIENTE: null,
  SIN_CORREO: null,
  USUARIO_INVALIDO: 'Esa cuenta no existe o está desactivada.',
  CERRADO_EN_DEMO: null,
  DEBE_CAMBIAR_CONTRASENA: 'Antes de seguir, cambia la contraseña que te asignaron.',
  CONTRASENA_ACTUAL_INCORRECTA: 'Tu contraseña actual no es esa. Revísala y vuelve a intentar.',
  // Archivos
  ARCHIVO_INVALIDO: null,
  ARCHIVO_VACIO: 'Ese archivo está vacío.',
  ARCHIVO_DEMASIADO_GRANDE: null,
  TIPO_NO_ADMITIDO: 'Sube un PDF o una imagen PNG o JPG.',
  TIPO_NO_COINCIDE:
    'Ese archivo no es lo que dice su extensión. Vuelve a guardarlo como PDF, PNG o JPG y súbelo otra vez.',
  CAMPO_INVALIDO: 'Ese archivo no va en este trámite. Recarga la página y vuelve a subirlo.',
  PORTADA_INVALIDA: 'No encontramos esa portada. Vuelve a subirla.',
  // Trámites
  TIPO_INVALIDO: 'Ese tipo de trámite ya no existe. Elige otro.',
  EVENTO_INVALIDO: 'Ese evento ya no existe. Elige otro.',
  EVENTO_NO_VERIFICADO: 'Ese evento todavía no está verificado. Espera a que dirección lo revise.',
  EVENTO_NO_APLICA: 'Este trámite no se pide para ese tipo de evento. Elige otro evento.',
  DATOS_INVALIDOS: 'Al formulario le faltan datos. Revisa los campos marcados.',
  DOCENTE_RESPONSABLE_REQUERIDO: 'Elige al docente responsable.',
  DOCENTE_RESPONSABLE_SIN_ROL: 'Esa persona no figura como docente este periodo. Elige a otra.',
  PARTICIPANTES_REQUERIDOS: 'Agrega al menos un participante.',
  MONTO_REQUERIDO: 'Indica cuánto apoyo pides.',
  MONTO_NO_PERMITIDO: 'Este trámite no lleva monto.',
  MONTO_EXCEDE: 'El monto pasa de lo que se puede aprobar. Revísalo.',
  MONTO_APROBADO_REQUERIDO: 'Escribe el monto que apruebas.',
  FECHAS_REQUERIDAS: 'Indica desde y hasta cuándo faltarás a clases.',
  FECHAS_INVALIDAS: 'La fecha de retorno es anterior a la de salida.',
  FECHAS_NO_PERMITIDAS: 'Este trámite no pide fechas.',
  ESTADO_NO_EDITABLE: 'Este trámite ya no se puede cambiar: está en revisión.',
  ESTADO_INCONSISTENTE: AVISA,
  ESTADO_TERMINAL: 'Este trámite ya terminó: no admite más cambios.',
  TRANSICION_INVALIDA: RECARGA,
  CADENA_VACIA: 'Este trámite todavía no tiene quién lo apruebe. Avísale a la dirección.',
  PASO_OBLIGATORIO: 'Este paso no se puede saltar.',
  ANTES_DE_INICIO: 'Todavía no llega la fecha de inicio.',
  REPORTE_PENDIENTE: 'Entrega tu reporte antes de cerrar el trámite.',
  COMENTARIO_REQUERIDO: 'Escribe un comentario que explique tu decisión.',
  YA_PARTICIPA: 'Esa persona ya está en el trámite.',
  TRAMITE_INDIVIDUAL: 'Este trámite es individual: no admite más participantes.',
  NO_PUEDE_QUITARSE: 'No puedes quitarte de tu propio trámite.',
  PADRON_INVALIDO: 'Esa persona no está en el padrón de este periodo.',
  ROL_INCOMPATIBLE: 'Desde el padrón solo se agregan estudiantes.',
  // Aprobaciones
  YA_DECIDIDA: 'Ya registraste tu decisión en este trámite.',
  CAMPO_DESCONOCIDO: RECARGA,
  // Eventos
  ESTADO_INVALIDO: 'Este evento ya fue revisado. Recarga para ver cómo quedó.',
  YA_INSCRITO: 'Ya estás inscrito en este evento.',
  INSCRIPCION_CERRADA: 'La inscripción a este evento ya cerró.',
  CURSOR_INVALIDO: 'La lista cambió. Recarga la página para verla desde el inicio.',
  // Padrón y periodos
  PADRON_CON_CONFLICTOS: null,
  PERIODO_DUPLICADO: 'Ya hay un periodo con ese nombre.',
  PERIODO_SOLAPADO: 'Esas fechas se cruzan con otro periodo.',
};

const POR_ESTADO: Record<number, string> = {
  403: 'No tienes permiso para hacer esto.',
  404: 'No encontramos lo que buscas. Puede que ya no exista o que no tengas acceso.',
  413: 'El archivo es demasiado grande.',
  429: 'Fueron muchos intentos seguidos. Espera un minuto y vuelve a probar.',
};

export const SIN_CONEXION =
  'No pudimos conectarnos con Convoca. Revisa tu conexión e inténtalo otra vez.';
const FALLA_GENERAL = 'Algo falló de nuestro lado. Inténtalo de nuevo en un momento.';

export function mensajeDeError(error: unknown): string {
  if (!(error instanceof ErrorApi) || error.status === 0) return SIN_CONEXION;
  if (esCodigoError(error.codigo)) return MENSAJES_ERROR[error.codigo] ?? error.message;
  // Un código que la API no conoce (p. ej. el proxy respondió sin pasar por ella): nunca se
  // muestra tal cual, porque no sabemos si está escrito para una persona.
  return POR_ESTADO[error.status] ?? FALLA_GENERAL;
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
