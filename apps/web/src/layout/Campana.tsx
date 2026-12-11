import { Bell, CheckCheck } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAvisos, useMarcarLeido } from '../api/consultas';
import { useSesion } from '../session/useSesion';
import { cx } from '../ui/cx';
import { Bloque, Cargando } from '../ui/Esqueleto';
import { MensajeError } from '../ui/MensajeError';
import { Vacio } from '../ui/Vacio';
import { haceCuanto } from '../utils/formato';

/**
 * Campana de avisos: el numero de no leidos (en cifra, no solo un punto de color) y un
 * panel con los ultimos avisos. Abrir uno lo marca como leido y lleva a su enlace.
 */
export function Campana() {
  const { usuario } = useSesion();
  const consulta = useAvisos(usuario !== null);
  const marcar = useMarcarLeido();
  const navegar = useNavigate();
  const [abierta, setAbierta] = useState(false);
  const panelId = useId();
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierta) return;
    const cerrar = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent ? e.key === 'Escape' : !raiz.current?.contains(e.target as Node)
      ) {
        setAbierta(false);
      }
    };
    document.addEventListener('mousedown', cerrar);
    document.addEventListener('keydown', cerrar);
    return () => {
      document.removeEventListener('mousedown', cerrar);
      document.removeEventListener('keydown', cerrar);
    };
  }, [abierta]);

  const noLeidos = consulta.data?.noLeidos ?? 0;

  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        onClick={() => {
          setAbierta((v) => !v);
        }}
        aria-expanded={abierta}
        aria-controls={panelId}
        aria-label={noLeidos > 0 ? `Avisos: ${noLeidos} sin leer` : 'Avisos'}
        className="se-presiona relative inline-flex size-11 items-center justify-center rounded-control border border-transparent text-texto-2 hover:border-borde hover:bg-texto/6 hover:text-texto"
      >
        <Bell aria-hidden className="size-5" />
        {noLeidos > 0 && (
          <span className="absolute top-1 right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-acento px-1 font-cifra text-[11px] font-semibold text-invertido tabular-nums">
            {noLeidos > 9 ? '9+' : noLeidos}
          </span>
        )}
      </button>

      <AnimatePresence>
        {abierta && (
          <motion.div
            id={panelId}
            role="dialog"
            aria-label="Avisos"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className={cx(
              'capa-flotante fixed inset-x-3 top-16 z-40 flex max-h-[70vh] flex-col overflow-hidden rounded-tarjeta border border-borde-fuerte',
              'sm:absolute sm:inset-x-auto sm:top-12 sm:right-0 sm:w-96',
            )}
          >
            <div className="flex items-center justify-between border-b border-borde px-4 py-3">
              <h2 className="text-[16px]">Avisos</h2>
              {noLeidos > 0 && (
                <span className="text-[13px] text-texto-2 tabular-nums">{noLeidos} sin leer</span>
              )}
            </div>
            <div className="overflow-y-auto">
              {consulta.isPending ? (
                <Cargando etiqueta="Cargando avisos">
                  <div className="flex flex-col gap-3 p-4">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="flex flex-col gap-2">
                        <Bloque className="h-4 w-3/4" />
                        <Bloque className="h-3 w-full" />
                      </div>
                    ))}
                  </div>
                </Cargando>
              ) : consulta.isError ? (
                <MensajeError
                  className="m-3"
                  error={consulta.error}
                  titulo="No pudimos traer tus avisos"
                  onReintentar={() => void consulta.refetch()}
                />
              ) : consulta.data.avisos.length === 0 ? (
                <Vacio ilustracion="campana" titulo="Todo al día" className="m-3 border-0">
                  Aquí te avisaremos cuando alguien revise tus trámites o te toque firmar uno.
                </Vacio>
              ) : (
                <ul className="divide-y divide-borde">
                  {consulta.data.avisos.map((aviso) => (
                    <li key={aviso.id}>
                      <button
                        type="button"
                        className={cx(
                          'flex w-full gap-3 px-4 py-3 text-left hover:bg-texto/4',
                          !aviso.leida && 'bg-acento/6',
                        )}
                        onClick={() => {
                          if (!aviso.leida) marcar.mutate(aviso.id);
                          setAbierta(false);
                          if (aviso.enlace) void navegar(aviso.enlace);
                        }}
                      >
                        <span
                          aria-hidden
                          className={cx(
                            'mt-2 size-2 shrink-0 rounded-full',
                            aviso.leida ? 'bg-transparent' : 'bg-acento',
                          )}
                        />
                        <span className="flex min-w-0 flex-col gap-0.5">
                          <span className={cx('text-[14px]', !aviso.leida && 'font-semibold')}>
                            {!aviso.leida && <span className="sr-only">Sin leer: </span>}
                            {aviso.titulo}
                          </span>
                          <span className="text-[13px] text-texto-2">{aviso.cuerpo}</span>
                          <span className="text-[12px] text-texto-2 tabular-nums">
                            {haceCuanto(aviso.creadaEn)}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {noLeidos > 0 && (
              <div className="border-t border-borde p-2">
                <button
                  type="button"
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-control text-[14px] hover:bg-texto/5"
                  onClick={() => {
                    for (const a of consulta.data?.avisos ?? []) if (!a.leida) marcar.mutate(a.id);
                  }}
                >
                  <CheckCheck aria-hidden className="size-4" />
                  Marcar todos como leídos
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
