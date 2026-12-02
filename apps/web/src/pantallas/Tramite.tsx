import { ArrowLeft, MessageSquareWarning } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { ErrorApi } from '../api/cliente';
import { useSolicitud } from '../api/consultas';
import { useSesion } from '../session/useSesion';
import { ClasesAfectadas } from '../tramites/ClasesAfectadas';
import { FormularioDinamico } from '../tramites/FormularioDinamico';
import { Participantes } from '../tramites/Participantes';
import { Respuestas } from '../tramites/Respuestas';
import { Encabezado } from '../ui/Encabezado';
import { Cargando, EsqueletoDetalle } from '../ui/Esqueleto';
import { EstadoChip } from '../ui/EstadoChip';
import { LineaTramite } from '../ui/LineaTramite';
import { MensajeError } from '../ui/MensajeError';
import { Panel } from '../ui/Panel';
import { SelloConstancia } from '../ui/SelloConstancia';
import { fechaHora, nombre } from '../utils/formato';
import { NoEncontrada } from './NoEncontrada';

/**
 * Una solicitud vista por quien la pide o participa: si es su BORRADOR u OBSERVADA, el
 * formulario para completarla o corregirla; si no, sus respuestas. Siempre la linea con
 * cada firma y las clases que se pierden.
 */
export function Tramite() {
  const id = Number(useParams().id);
  const consulta = useSolicitud(id);
  const { usuario } = useSesion();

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
  const editable = esMia && (detalle.estado === 'BORRADOR' || detalle.estado === 'OBSERVADA');
  const observacion =
    detalle.estado === 'OBSERVADA'
      ? detalle.firmas.filter((f) => f.decision === 'OBSERVADA').at(-1)
      : undefined;
  const ultimaFirma = detalle.firmas.at(-1);

  return (
    <>
      <Link
        to="/tramites"
        className="mb-2 inline-flex min-h-11 items-center gap-2 text-[14px] text-tinta/75 hover:text-tinta"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Mis trámites
      </Link>
      <Encabezado
        antetitulo={<span className="tabular-nums">{detalle.codigo}</span>}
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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="flex flex-col gap-4">
          {observacion && (
            <div
              role="status"
              className="flex gap-3 rounded-tarjeta border border-observado/40 bg-observado/8 p-4"
            >
              <MessageSquareWarning aria-hidden className="mt-0.5 size-5 shrink-0 text-observado" />
              <div>
                <p className="font-medium">
                  {observacion.aprobador ? nombre(observacion.aprobador) : 'Quien la revisó'} pidió
                  correcciones
                </p>
                {observacion.comentario && <p className="mt-1">«{observacion.comentario}»</p>}
                <p className="mt-1 text-[14px] text-tinta/75">
                  Corrige lo que te piden y reenvíala: vuelve al mismo paso.
                </p>
              </div>
            </div>
          )}

          {detalle.estado === 'APROBADA' && (
            <div className="flex flex-col items-center gap-3 rounded-tarjeta border border-aprobado/30 bg-aprobado/5 p-4 sm:flex-row">
              <SelloConstancia codigo={detalle.codigo} fecha={ultimaFirma?.firmadaEn ?? null} />
              <div>
                <p className="font-titulo text-[20px] font-semibold">Tu solicitud está aprobada</p>
                <p className="text-tinta/75">
                  Firmaron todos los pasos
                  {ultimaFirma ? `, el último el ${fechaHora(ultimaFirma.firmadaEn)}` : ''}.
                </p>
              </div>
            </div>
          )}

          <Panel
            titulo={
              editable
                ? observacion
                  ? 'Corrige tu solicitud'
                  : 'Completa tu solicitud'
                : 'Lo que pediste'
            }
          >
            {editable ? (
              <FormularioDinamico key={detalle.id} detalle={detalle} />
            ) : (
              <Respuestas detalle={detalle} />
            )}
          </Panel>

          {!editable && detalle.tipo.esGrupal && (
            <Panel titulo="Quiénes van">
              <Participantes detalle={detalle} editable={false} />
            </Panel>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <Panel titulo="Cómo va">
            <LineaTramite
              pasos={detalle.tipo.pasos}
              firmas={detalle.firmas}
              estado={detalle.estado}
              pasoActual={detalle.pasoActual}
              enviadaEn={detalle.enviadaEn}
            />
          </Panel>
          <Panel titulo="Clases que se pierden">
            <ClasesAfectadas solicitudId={detalle.id} />
          </Panel>
        </div>
      </div>
    </>
  );
}
