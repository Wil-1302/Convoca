/**
 * Los latidos (.latido, .latido-vivo) solo corren mientras se ven: un solo
 * IntersectionObserver para toda la app marca con data-fuera los que salen de la pantalla, y
 * index.css les apaga la animacion. Asi una pagina larga no gasta cuadros en ondas que nadie
 * mira (lo mide `make rendimiento`).
 */
const SELECTOR = '.latido, .latido-vivo';

export function vigilarLatidos(raiz: HTMLElement): () => void {
  if (typeof IntersectionObserver === 'undefined' || typeof MutationObserver === 'undefined')
    return () => undefined;

  const vista = new IntersectionObserver(
    (entradas) => {
      for (const entrada of entradas) {
        entrada.target.toggleAttribute('data-fuera', !entrada.isIntersecting);
      }
    },
    { rootMargin: '40px' },
  );
  const vigilados = new WeakSet<Element>();
  const vigilar = (elemento: Element) => {
    if (vigilados.has(elemento)) return;
    vigilados.add(elemento);
    vista.observe(elemento);
  };
  const buscar = (nodo: Node) => {
    if (!(nodo instanceof Element)) return;
    if (nodo.matches(SELECTOR)) vigilar(nodo);
    nodo.querySelectorAll(SELECTOR).forEach(vigilar);
  };

  buscar(raiz);
  // Lo que React agrega despues, o un punto que pasa a estar vivo (cambia su clase).
  const cambios = new MutationObserver((registros) => {
    for (const registro of registros) {
      if (registro.type === 'attributes') buscar(registro.target);
      else registro.addedNodes.forEach(buscar);
    }
  });
  cambios.observe(raiz, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class'],
  });
  return () => {
    cambios.disconnect();
    vista.disconnect();
  };
}
