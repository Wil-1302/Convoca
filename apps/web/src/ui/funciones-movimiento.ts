/**
 * Las funciones de layout de motion (domMax: el indicador que se desliza en la navegacion).
 * Van en su propio pedazo de JS y llegan despues de la primera pantalla (Marco, LazyMotion);
 * mientras, el indicador cambia de lugar sin deslizarse. Nada depende de ellas para funcionar.
 */
export { domMax as default } from 'motion/react';
