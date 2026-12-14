/**
 * Los nombres del juego de ilustraciones (los dibujos estan en Ilustracion.tsx). Aparte del
 * componente para que la galeria pueda recorrerlos todos.
 */
export const ILUSTRACIONES = [
  'cartelera',
  'busqueda',
  'tramites',
  'aldia',
  'avisos',
  'padron',
  'periodos',
  'acceso',
  'cumbre',
  'calendario',
  'inscripciones',
  'personas',
  'fluye',
  'sello',
  'sendero',
  'castillete',
  'senal',
] as const;
export type Ilustracion = (typeof ILUSTRACIONES)[number];
