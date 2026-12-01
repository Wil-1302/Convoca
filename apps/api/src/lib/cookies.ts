/**
 * Parsea la cabecera Cookie ("a=1; b=2"). Solo se usa para el refresh token, asi que
 * no hace falta cookie-parser. Un valor mal codificado se ignora en vez de fallar.
 */
export function leerCookies(cabecera: string | undefined): Record<string, string> {
  // Sin prototipo: una cookie llamada "__proto__" no puede alterar el objeto.
  const cookies = Object.create(null) as Record<string, string>;
  if (!cabecera) return cookies;

  for (const par of cabecera.split(';')) {
    const separador = par.indexOf('=');
    if (separador <= 0) continue;
    const nombre = par.slice(0, separador).trim();
    if (!nombre || Object.hasOwn(cookies, nombre)) continue;
    try {
      cookies[nombre] = decodeURIComponent(par.slice(separador + 1).trim());
    } catch {
      // Codificacion invalida: se descarta esta cookie.
    }
  }
  return cookies;
}
