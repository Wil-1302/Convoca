import type { TipoTramiteCatalogo } from '@convoca/compartido';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { claves, useTiposTramite } from '../api/consultas';
import { solicitudes } from '../api/endpoints';
import { Encabezado } from '../ui/Encabezado';
import { Cargando, EsqueletoFila } from '../ui/Esqueleto';
import { ErrorEnLinea, MensajeError } from '../ui/MensajeError';
import { Cascada, ElementoCascada } from '../ui/Cascada';
import { TarjetaTipoTramite } from '../ui/TarjetaTipoTramite';
import { BuscarEvento } from '../tramites/BuscarEvento';
import { Boton } from '../ui/Boton';
import { Campo } from '../ui/Campos';
import { Panel } from '../ui/Panel';
import type { OpcionBuscable } from '../ui/SelectorBuscable';

/**
 * Nuevo tramite (/tramites/nuevo): eliges el tipo en una tarjeta (para que sirve, que
 * documentos pide, quien firma y cuanto suele tardar) y se crea el borrador, que se abre en
 * /tramites/:id para llenarlo por pasos. Desde "Hacer un trámite" en un evento llega con ?tipo=...&evento=...: si ya hay un borrador de
 * ese tipo para ese evento, se retoma en vez de crear otro. Si el tipo elegido aqui requiere
 * un evento (la API lo exige ya en el borrador), antes de crearlo se busca el evento.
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
  /** Tipo elegido que espera su evento antes de crear el borrador. */
  const [paraEvento, setParaEvento] = useState<TipoTramiteCatalogo | null>(null);
  const [evento, setEvento] = useState<OpcionBuscable | null>(null);

  function elegir(tipo: TipoTramiteCatalogo) {
    if (tipo.requiereEvento && eventoId === null) {
      setError(null);
      setParaEvento(tipo);
      window.scrollTo({ top: 0 });
      return;
    }
    void empezar(tipo.codigo);
  }

  async function empezar(tipo: string, evento = eventoId) {
    setError(null);
    setCreando(tipo);
    try {
      const mias = await solicitudes.mias();
      const existente = mias.solicitudes.find(
        (s) =>
          s.estado === 'BORRADOR' &&
          s.miRol === 'SOLICITANTE' &&
          s.tipo.codigo === tipo &&
          (s.evento?.id ?? null) === evento,
      );
      const id =
        existente?.id ??
        (await solicitudes.crear({ tipo, ...(evento ? { eventoId: evento } : {}) })).id;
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
      <Encabezado
        titulo="Nuevo trámite"
        bajada="¿Qué necesitas pedir? Cada uno dice qué documentos pide, quién firma y cuánto suele tardar."
      />
      <ErrorEnLinea error={error} />
      {paraEvento ? (
        <Panel
          titulo={paraEvento.nombre}
          accion={
            <Boton
              variante="fantasma"
              icono={ArrowLeft}
              onClick={() => {
                setParaEvento(null);
                setEvento(null);
              }}
            >
              Otro trámite
            </Boton>
          }
        >
          <div className="flex flex-col gap-4">
            <Campo
              etiqueta="¿Para qué evento?"
              obligatorio
              ayuda="Busca entre todos los eventos que siguen en pie. Si el tuyo no está, publícalo primero en la cartelera."
            >
              {({ id, describedBy, invalido }) => (
                <BuscarEvento
                  id={id}
                  tiposEvento={paraEvento.tiposEvento}
                  valor={evento}
                  invalido={invalido}
                  describedBy={describedBy}
                  onElegir={setEvento}
                />
              )}
            </Campo>
            <div className="flex justify-end">
              <Boton
                variante="principal"
                iconoFinal={ArrowRight}
                disabled={evento === null || creando !== null}
                onClick={() => {
                  if (evento) void empezar(paraEvento.codigo, evento.id);
                }}
              >
                {creando ? 'Preparando…' : 'Empezar'}
              </Boton>
            </div>
          </div>
        </Panel>
      ) : tipos.isPending ? (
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
          {tipos.data.map((tipo) => (
            <ElementoCascada key={tipo.codigo}>
              <TarjetaTipoTramite
                tipo={tipo}
                ocupado={creando !== null}
                onElegir={() => {
                  elegir(tipo);
                }}
              />
            </ElementoCascada>
          ))}
        </Cascada>
      )}
    </>
  );
}
