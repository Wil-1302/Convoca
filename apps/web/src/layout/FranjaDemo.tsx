import { useAjustes } from '../api/consultas';

/**
 * Arriba de todas las pantallas cuando la instalacion es la demo (CONVOCA_DEMO=true): que
 * nadie tome por reales los datos inventados. Discreta: una linea, sin brillo, se va al
 * hacer scroll.
 */
export function FranjaDemo() {
  const { data } = useAjustes();
  return data?.demo ? <TiraDemo /> : null;
}

/** La franja en si (la galeria la muestra sin preguntar a la API). */
export function TiraDemo() {
  return (
    <p className="relative z-40 border-b border-observado/30 bg-fondo px-3 py-1 text-center font-cifra text-[11px] tracking-[0.08em] text-observado uppercase">
      Versión de demostración · datos inventados
    </p>
  );
}
