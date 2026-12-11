import type { TipoTramitePublico } from '@convoca/compartido';
import { ArrowLeft, ChevronRight, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { claves, useTiposTramite } from '../api/consultas';
import { solicitudes } from '../api/endpoints';
import { Encabezado } from '../ui/Encabezado';
import { Cargando, EsqueletoFila } from '../ui/Esqueleto';
import { ErrorEnLinea, MensajeError } from '../ui/MensajeError';
import { Cascada, ElementoCascada } from '../ui/Cascada';

/**
 * Nuevo tramite: eliges el tipo y se crea el borrador, que se abre en /tramites/:id para
 * llenarlo. Desde "Hacer un trámite" en un evento llega con ?tipo=...&evento=...: si ya hay un borrador de
 * ese tipo para ese evento, se retoma en vez de crear otro.
 */
export function TramiteNuevo() {
  const [parametros] = useSearchParams();
  const tipoInicial = parametros.get('tipo');
  const eventoId = Number(parametros.get('evento')) || null;
  const navegar = useNavigate();
  const cliente = useQueryClient();
  const tipos = useTiposTramite();
  const [error, setError] = useState<unknown>(null);
  const [creando, setCreando] = useState<string | null>(null);
  const yaPedido = useRef(false);

  async function empezar(tipo: string) {
    setError(null);
    setCreando(tipo);
    try {
      const mias = await solicitudes.mias();
      const existente = mias.solicitudes.find(
        (s) =>
          s.estado === 'BORRADOR' &&
          s.miRol === 'SOLICITANTE' &&
          s.tipo.codigo === tipo &&
          (s.evento?.id ?? null) === eventoId,
      );
      const id =
        existente?.id ?? (await solicitudes.crear({ tipo, ...(eventoId ? { eventoId } : {}) })).id;
      await cliente.invalidateQueries({ queryKey: claves.misSolicitudes });
      void navegar(`/tramites/${id}`, { replace: true });
    } catch (e) {
      setError(e);
      setCreando(null);
    }
  }

  useEffect(() => {
    if (tipoInicial && !yaPedido.current) {
      yaPedido.current = true;
      void empezar(tipoInicial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipoInicial]);

  if (tipoInicial && !error) {
    return (
      <Cargando etiqueta="Preparando tu solicitud">
        <div className="flex flex-col gap-3">
          <EsqueletoFila />
          <EsqueletoFila />
        </div>
      </Cargando>
    );
  }

  return (
    <>
      <Link
        to="/tramites"
        className="mb-2 inline-flex min-h-11 items-center gap-2 text-[14px] text-texto-2 hover:text-texto"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Mis trámites
      </Link>
      <Encabezado titulo="Nuevo trámite" bajada="¿Qué necesitas pedir?" />
      <ErrorEnLinea error={error} />
      {tipos.isPending ? (
        <Cargando etiqueta="Cargando los trámites">
          <div className="flex flex-col gap-3">
            {[0, 1, 2, 3].map((i) => (
              <EsqueletoFila key={i} />
            ))}
          </div>
        </Cargando>
      ) : tipos.isError ? (
        <MensajeError
          error={tipos.error}
          titulo="No pudimos cargar los trámites"
          onReintentar={() => void tipos.refetch()}
        />
      ) : (
        <Cascada className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          {tipos.data.map((tipo: TipoTramitePublico) => (
            <ElementoCascada key={tipo.codigo}>
              <button
                type="button"
                disabled={creando !== null}
                onClick={() => void empezar(tipo.codigo)}
                className="group flex h-full w-full items-center gap-3 rounded-tarjeta border border-borde bg-superficie p-4 text-left transition-[border-color] duration-150 hover:border-borde-fuerte disabled:opacity-60"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="font-titulo text-[17px] font-semibold">{tipo.nombre}</span>
                  <span className="text-[14px] text-texto-2">{tipo.descripcion}</span>
                  {tipo.esGrupal && (
                    <span className="mt-1 inline-flex items-center gap-1.5 text-[13px] text-texto-2">
                      <Users aria-hidden className="size-4" />
                      Puede ser en grupo
                    </span>
                  )}
                </span>
                <ChevronRight
                  aria-hidden
                  className="size-5 shrink-0 text-texto-3 group-hover:text-texto"
                />
              </button>
            </ElementoCascada>
          ))}
        </Cascada>
      )}
    </>
  );
}
