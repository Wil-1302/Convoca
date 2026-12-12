import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Si el elemento esta en pantalla (con un margen). Para que lo que late o brilla solo se
 * anime mientras se ve: fuera de la vista no gasta cuadros.
 */
export function useEnVista<T extends Element>(margen = '80px'): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const elemento = ref.current;
    if (!elemento || typeof IntersectionObserver === 'undefined') return;
    const observador = new IntersectionObserver(
      ([entrada]) => {
        setVisible(entrada?.isIntersecting ?? false);
      },
      { rootMargin: margen },
    );
    observador.observe(elemento);
    return () => {
      observador.disconnect();
    };
  }, [margen]);
  return [ref, visible];
}
