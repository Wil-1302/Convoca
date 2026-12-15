/**
 * Todos los codigos de error que puede responder la API ({ error: { codigo, mensaje } }).
 * AppError solo acepta estos, y la web tiene un mensaje para cada uno (utils/errores.ts, un
 * Record<CodigoError, …>): un codigo nuevo no compila hasta que la web sepa que decir.
 */
export const CODIGOS_ERROR = [
  // Generales (middleware y AppError)
  'VALIDACION',
  'JSON_INVALIDO',
  'CUERPO_DEMASIADO_GRANDE',
  'ERROR_INTERNO',
  'NO_ENCONTRADO',
  'NO_AUTENTICADO',
  'PROHIBIDO',
  'CONFLICTO',
  'SOLICITUD_INVALIDA',
  'DEMASIADAS_PETICIONES',
  // Sesion y cuentas
  'CREDENCIALES_INVALIDAS',
  'SESION_INVALIDA',
  'TOKEN_VENCIDO',
  'FUERA_DEL_PADRON',
  'YA_REGISTRADO',
  'CODIGO_INCORRECTO',
  'CODIGO_INVALIDO',
  'CODIGO_VENCIDO',
  'CODIGO_AGOTADO',
  'ESPERA_REENVIO',
  'DEMASIADOS_CODIGOS',
  'CORREO_NO_ENVIADO',
  'CORREO_PRUEBA_FALLIDA',
  'CORREO_SIN_GUARDAR',
  'CUENTA_PENDIENTE',
  'SIN_CORREO',
  'USUARIO_INVALIDO',
  // Version de demostracion
  'CERRADO_EN_DEMO',
  // Contrasena propia
  'DEBE_CAMBIAR_CONTRASENA',
  'CONTRASENA_ACTUAL_INCORRECTA',
  // Archivos
  'ARCHIVO_INVALIDO',
  'ARCHIVO_VACIO',
  'ARCHIVO_DEMASIADO_GRANDE',
  'TIPO_NO_ADMITIDO',
  'TIPO_NO_COINCIDE',
  'CAMPO_INVALIDO',
  'PORTADA_INVALIDA',
  // Tramites
  'TIPO_INVALIDO',
  'EVENTO_INVALIDO',
  'EVENTO_NO_VERIFICADO',
  'EVENTO_NO_APLICA',
  'DATOS_INVALIDOS',
  'DOCENTE_RESPONSABLE_REQUERIDO',
  'DOCENTE_RESPONSABLE_SIN_ROL',
  'PARTICIPANTES_REQUERIDOS',
  'MONTO_REQUERIDO',
  'MONTO_NO_PERMITIDO',
  'MONTO_EXCEDE',
  'MONTO_APROBADO_REQUERIDO',
  'FECHAS_REQUERIDAS',
  'FECHAS_INVALIDAS',
  'FECHAS_NO_PERMITIDAS',
  'ESTADO_NO_EDITABLE',
  'ESTADO_INCONSISTENTE',
  'ESTADO_TERMINAL',
  'TRANSICION_INVALIDA',
  'CADENA_VACIA',
  'PASO_OBLIGATORIO',
  'ANTES_DE_INICIO',
  'REPORTE_PENDIENTE',
  'COMENTARIO_REQUERIDO',
  'YA_PARTICIPA',
  'TRAMITE_INDIVIDUAL',
  'NO_PUEDE_QUITARSE',
  'PADRON_INVALIDO',
  'ROL_INCOMPATIBLE',
  // Aprobaciones
  'YA_DECIDIDA',
  'CAMPO_DESCONOCIDO',
  // Eventos
  'ESTADO_INVALIDO',
  'YA_INSCRITO',
  'INSCRIPCION_CERRADA',
  'CURSOR_INVALIDO',
  // Padron y periodos
  'PADRON_CON_CONFLICTOS',
  'PERIODO_DUPLICADO',
  'PERIODO_SOLAPADO',
] as const;

export type CodigoError = (typeof CODIGOS_ERROR)[number];

export function esCodigoError(valor: unknown): valor is CodigoError {
  return typeof valor === 'string' && (CODIGOS_ERROR as readonly string[]).includes(valor);
}
