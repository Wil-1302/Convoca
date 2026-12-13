/**
 * Lo que trae el boton de un correo: ?correo=<correo> y, si el correo lleva un codigo,
 * &paso=codigo. Un correo que no parece correo se ignora (se pide como siempre).
 */
export function etapaDelEnlace(parametros: URLSearchParams): {
  correo: string;
  conCodigo: boolean;
} {
  const correo = (parametros.get('correo') ?? '').trim().toLowerCase();
  const valido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) && correo.length <= 150;
  return {
    correo: valido ? correo : '',
    conCodigo: valido && parametros.get('paso') === 'codigo',
  };
}
