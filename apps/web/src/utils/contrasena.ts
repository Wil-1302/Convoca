/** Sin letras ni cifras que se confunden al dictarlas (0/O, 1/l/I). */
const ALFABETO = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Contrasena al azar de 14 caracteres (crypto del navegador; nunca sale de esta pestaña). */
export function generarContrasena(largo = 14): string {
  const azar = crypto.getRandomValues(new Uint32Array(largo));
  return Array.from(azar, (n) => ALFABETO[n % ALFABETO.length]).join('');
}
