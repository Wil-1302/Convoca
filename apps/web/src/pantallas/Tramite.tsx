import { NOMBRES_ROL, muestraClasesAfectadas, type DetalleSolicitud } from '@convoca/compartido';
import { ArrowLeft, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ErrorApi } from '../api/cliente';
import { useSolicitud } from '../api/consultas';
import { useSesion } from '../session/useSesion';
import { ClasesAfectadas } from '../tramites/ClasesAfectadas';
import { FormularioDinamico } from '../tramites/FormularioDinamico';
import {
  NOMBRE_PASO,
  camposMarcados,
  etiquetasDe,
  pasoDeLaObservacion,
  pasosDelFormulario,
} from '../tramites/pasos';
import { Participantes } from '../tramites/Participantes';
import { Respuestas } from '../tramites/Respuestas';
import { AvisoObservacion } from '../ui/AvisoObservacion';
import { Boton } from '../ui/Boton';
import { MarcaPorCorregir } from '../ui/Campos';
import { Encabezado } from '../ui/Encabezado';
import { Cargando, EsqueletoDetalle } from '../ui/Esqueleto';
import { EstadoChip } from '../ui/EstadoChip';
import { LineaTramite } from '../ui/LineaTramite';
import { MensajeError } from '../ui/MensajeError';
import { Panel } from '../ui/Panel';
import { SelloConstancia } from '../ui/SelloConstancia';
import { fechaHora, nombre } from '../utils/formato';
import { NoEncontrada } from './NoEncontrada';

const CLAVE_SELLO = (id: number) => `convoca:sello-visto:${id}`;

/**
 * El sello cae la primera vez que se entra a una solicitud aprobada, no cada vez que se abre:
 * se recuerda en este navegador. Sin almacenamiento (modo privado estricto), cae siempre.
 */
function usePrimeraVez(id: number): boolean {
  const [primera] = useState(() => {
    try {
      if (window.localStorage.getItem(CLAVE_SELLO(id))) return false;
      window.localStorage.setItem(CLAVE_SELLO(id), new Date().toISOString());
      return true;
    } catch {
      return true;
    }
  });
  return primera;
}

function Aprobada({ detalle }: { detalle: DetalleSolicitud }) {
  const primeraVez = usePrimeraVez(detalle.id);
  const ultima = detalle.firmas.at(-1);
  return (
    <section
      aria-labelledby="titulo-aprobada"
      className="flex flex-col items-center gap-4 rounded-tarjeta border border-aprobado/35 bg-aprobado/6 p-5 text-center sm:flex-row sm:text-left"
    >
      <SelloConstancia
        codigo={detalle.codigo}
        fecha={ultima?.firmadaEn ?? null}
        animado={primeraVez}
        className="size-40 shrink-0 sm:size-44"
      />
      <div className="flex min-w-0 flex-col gap-2">
        <h2 id="titulo-aprobada" className="text-[22px]">
          Tu solicitud está aprobada
        </h2>
        <p className="text-texto-2">
          Firmaron todos los pasos
          {ultima ? `, el último el ${fechaHora(ultima.firmadaEn)}` : ''}. Muestra este código si te
          lo piden:
        </p>
        <p
          className="w-fit rounded-control border border-aprobado/40 bg-elevada px-3 py-2 font-cifra text-[20px] font-medium tracking-[0.04em] text-texto sm:text-[24px]"
          aria-label={`Código de la solicitud: ${detalle.codigo}`}
        >
          {detalle.codigo}
        </p>
      </div>
    </section>
  );
}

/**
 * Una solicitud vista por quien la pide o participa.
 * - BORRADOR propio: el formulario por pasos.
 * - OBSERVADA propia: la observacion arriba, con «Corregir», que abre el formulario en el paso
 *   que corresponde (?corregir=<paso>).
 * - APROBADA: el sello (cae la primera vez) y el codigo bien visible.
 * Siempre, la linea con cada firma y las clases que se pierden, como agenda por dia.
 */
export function Tramite() {
  const id = Number(useParams().id);
  const consulta = useSolicitud(id);
  const { usuario } = useSesion();
  const [parametros, setParametros] = useSearchParams();

  if (consulta.isPending) {
    return (
      <Cargando etiqueta="Cargando el trámite">
        <EsqueletoDetalle />
      </Cargando>
    );
  }
  if (consulta.isError) {
    if (consulta.error instanceof ErrorApi && consulta.error.status === 404)
      return <NoEncontrada />;
    return (
      <MensajeError
        error={consulta.error}
        titulo="No pudimos cargar el trámite"
        onReintentar={() => void consulta.refetch()}
      />
    );
  }

  const detalle = consulta.data;
  const esMia = detalle.solicitante.id === usuario?.id;
  const observacion =
    detalle.estado === 'OBSERVADA'
      ? detalle.firmas.filter((f) => f.decision === 'OBSERVADA').at(-1)
      : undefined;
  const pasoCorregir = pasoDeLaObservacion(observacion, detalle.tipo);
  const marcados = camposMarcados(observacion, detalle.tipo);
  const pedido = pasosDelFormulario(detalle.tipo).find((p) => p === parametros.get('corregir'));
  const corrigiendo = esMia && detalle.estado === 'OBSERVADA' && pedido !== undefined;
  const llenando = esMia && detalle.estado === 'BORRADOR';
  const conFormulario = llenando || corrigiendo;
  const rolObservo = observacion
    ? detalle.tipo.pasos.find((p) => p.orden === observacion.paso)
    : undefined;

  const corregir = () => {
    setParametros({ corregir: pasoCorregir });
    window.scrollTo({ top: 0 });
  };
  const dejarDeCorregir = () => {
    setParametros({});
  };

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
        antetitulo={<span className="font-cifra tracking-[0.04em]">{detalle.codigo}</span>}
        titulo={detalle.tipo.nombre}
        bajada={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <EstadoChip estado={detalle.estado} />
            {detalle.evento && (
              <Link
                to={`/eventos/${detalle.evento.id}`}
                className="underline-offset-4 hover:underline"
              >
                {detalle.evento.titulo}
              </Link>
            )}
          </span>
        }
      />

      <div className="flex flex-col gap-4">
        {observacion && (
          <AvisoObservacion
            quien={observacion.aprobador ? nombre(observacion.aprobador) : 'Quien la revisó'}
            rol={rolObservo ? NOMBRES_ROL[rolObservo.rolAprobador] : 'revisión'}
            comentario={observacion.comentario}
            cuando={observacion.firmadaEn}
            paso={NOMBRE_PASO[pasoCorregir]}
            campos={marcados.map((c) => c.etiqueta)}
            {...(esMia && !corrigiendo ? { onCorregir: corregir } : {})}
          />
        )}

        {detalle.estado === 'APROBADA' && <Aprobada detalle={detalle} />}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px] lg:items-start">
          <div className="flex min-w-0 flex-col gap-4">
            {conFormulario ? (
              <Panel
                titulo={corrigiendo ? 'Corrige tu solicitud' : 'Completa tu solicitud'}
                accion={
                  corrigiendo && (
                    <Boton variante="fantasma" icono={X} onClick={dejarDeCorregir}>
                      Cancelar
                    </Boton>
                  )
                }
              >
                <FormularioDinamico
                  key={`${detalle.id}-${pedido ?? ''}`}
                  detalle={detalle}
                  pasoInicial={corrigiendo ? pedido : undefined}
                  onListo={dejarDeCorregir}
                />
              </Panel>
            ) : (
              <>
                <Panel titulo="Lo que pediste">
                  <Respuestas detalle={detalle} observados={observacion?.camposObservados} />
                </Panel>
                {detalle.tipo.esGrupal && (
                  <Panel
                    titulo="Quiénes van"
                    accion={
                      observacion?.camposObservados.includes('participantes') && (
                        <MarcaPorCorregir />
                      )
                    }
                  >
                    <Participantes detalle={detalle} editable={false} />
                  </Panel>
                )}
              </>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <Panel titulo="Cómo va">
              <LineaTramite
                pasos={detalle.tipo.pasos}
                firmas={detalle.firmas}
                estado={detalle.estado}
                pasoActual={detalle.pasoActual}
                enviadaEn={detalle.enviadaEn}
                etiquetas={etiquetasDe(detalle.tipo)}
              />
            </Panel>
            {!llenando && muestraClasesAfectadas(detalle.tipo, detalle) && (
              <Panel titulo="Clases que se pierden">
                <ClasesAfectadas solicitudId={detalle.id} />
              </Panel>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
