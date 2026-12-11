/**
 * Movimiento de Convoca como sistema: cada cosa que se mueve tiene nombre, duracion y
 * curva (ver la skill convoca-ui, "Movimiento"). Las duraciones de hover y presion viven en
 * index.css (--duracion-hover, --duracion-presion) porque son CSS puro.
 *
 * Reglas: solo transform y opacity; nada retrasa una accion (no hay animaciones de salida
 * que hagan esperar); con prefers-reduced-motion todo queda quieto (MotionConfig
 * reducedMotion="user" en main.tsx y el bloque final de index.css).
 */

/** Curva de salida: arranca rapido y se posa. La de todo lo que entra. */
export const EASE_SALIDA = [0.16, 1, 0.3, 1] as const;

export const MOVIMIENTO = {
  /** Entrada de pagina: el contenido sube 10 px y aparece. */
  pagina: { duracion: 0.26, desplazamiento: 10 },
  /** Aparicion al hacer scroll: una sola vez, cuando asoma un 15 %. */
  aparicion: { duracion: 0.36, desplazamiento: 16, umbral: 0.15 },
  /** Cascada de listas: 40 ms entre elementos, 220 ms cada uno. */
  cascada: { paso: 0.04, duracion: 0.22, desplazamiento: 8 },
  /** Contadores: de 0 a la cifra final. */
  contador: { duracion: 0.9 },
  /** El sello cae como un timbre: llega grande, girado, y se asienta. */
  sello: { duracion: 0.52, escalaInicial: 1.18, giroInicial: -16, giroFinal: -6 },
} as const;

/** Variantes listas para motion. */
export const variantesPagina = {
  initial: { opacity: 0, y: MOVIMIENTO.pagina.desplazamiento },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: MOVIMIENTO.pagina.duracion, ease: EASE_SALIDA },
  },
} as const;

export const variantesLista = {
  visible: { transition: { staggerChildren: MOVIMIENTO.cascada.paso } },
} as const;

export const variantesElemento = {
  oculto: { opacity: 0, y: MOVIMIENTO.cascada.desplazamiento },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: MOVIMIENTO.cascada.duracion, ease: EASE_SALIDA },
  },
} as const;
