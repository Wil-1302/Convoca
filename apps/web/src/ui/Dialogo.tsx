import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Boton } from './Boton';
import { cx } from './cx';

/**
 * Ventana modal (capa 3: flota sobre el contenido, con desenfoque). Usa <dialog> nativo:
 * el foco queda adentro, Esc cierra y el resto de la pagina queda inerte. Sin animacion de
 * salida: cerrar es instantaneo.
 */
export function Dialogo({
  abierto,
  titulo,
  bajada,
  onCerrar,
  children,
  ancho = 'md',
}: {
  abierto: boolean;
  titulo: string;
  bajada?: ReactNode;
  onCerrar: () => void;
  children: ReactNode;
  ancho?: 'md' | 'xl';
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (abierto && !dialogo.open) dialogo.showModal();
    if (!abierto && dialogo.open) dialogo.close();
  }, [abierto]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        e.preventDefault();
        onCerrar();
      }}
      className={cx(
        'capa-flotante m-auto max-h-[calc(100dvh-24px)] overflow-y-auto overscroll-contain w-[calc(100%-24px)] rounded-tarjeta border border-borde-fuerte p-0 text-texto',
        'backdrop:bg-fondo/75',
        ancho === 'md' ? 'max-w-lg' : 'max-w-4xl',
      )}
    >
      {abierto && (
        <div className="flex flex-col gap-4 p-4 sm:p-6">
          <header className="flex items-start gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <h2 id={idTitulo} className="text-[22px]">
                {titulo}
              </h2>
              {bajada && <p className="text-[14px] text-texto-2">{bajada}</p>}
            </div>
            <Boton variante="fantasma" icono={X} aria-label="Cerrar" onClick={onCerrar} />
          </header>
          {children}
        </div>
      )}
    </dialog>
  );
}
