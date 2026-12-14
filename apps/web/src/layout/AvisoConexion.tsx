import { onlineManager, useMutationState } from '@tanstack/react-query';
import { CloudOff } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { cx } from '../ui/cx';

const suscribir = (avisar: () => void) => onlineManager.subscribe(avisar);
const enLinea = () => onlineManager.isOnline();

/**
 * Aviso de que se cortó la conexión: flota abajo (encima de la navegación inferior) sin mover
 * la pantalla ni tapar lo que se escribe. Lo que se estaba guardando queda en pausa y React
 * Query lo envía solo cuando vuelve la señal (mutaciones en pausa + reintento en main.tsx);
 * el aviso dice cuántas cosas esperan.
 */
export function AvisoConexion({ className }: { className?: string }) {
  const conectado = useSyncExternalStore(suscribir, enLinea, () => true);
  const enEspera = useMutationState({
    filters: { status: 'pending' },
    select: (m) => m.state.isPaused,
  }).filter(Boolean).length;

  return (
    // Region viva siempre montada (para que se anuncie al aparecer), pero sin role="status":
    // ese rol es de los mensajes de la pantalla, y aqui casi siempre esta vacia.
    <div
      aria-live="polite"
      className={cx(
        'pointer-events-none fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center md:bottom-4',
        className,
      )}
    >
      {!conectado && <TarjetaSinConexion enEspera={enEspera} />}
    </div>
  );
}

/** La tarjeta del aviso (también la muestra la galería). */
export function TarjetaSinConexion({ enEspera }: { enEspera: number }) {
  return (
    <p className="capa-flotante pointer-events-auto flex max-w-md items-start gap-2.5 rounded-tarjeta border border-observado/45 px-3.5 py-2.5 text-[14px]">
      <CloudOff aria-hidden className="mt-0.5 size-[18px] shrink-0 text-observado" />
      <span>
        <span className="font-medium">Sin conexión.</span>{' '}
        <span className="text-texto-2">
          {enEspera > 0
            ? `Guardaremos ${enEspera === 1 ? 'lo que enviaste' : `tus ${enEspera} cambios`} apenas vuelva la señal.`
            : 'Puedes seguir mirando; lo que guardes se enviará apenas vuelva la señal.'}
        </span>
      </span>
    </p>
  );
}
