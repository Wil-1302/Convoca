import { decisionSchema, type AccionDecision } from '@convoca/compartido';
import { ArrowLeft, Check, MessageSquareWarning, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ErrorApi } from '../api/cliente';
import { useDecidir, useSolicitud } from '../api/consultas';
import { ClasesAfectadas } from '../tramites/ClasesAfectadas';
import { Participantes } from '../tramites/Participantes';
import { Respuestas } from '../tramites/Respuestas';
import { Boton } from '../ui/Boton';
import { AreaTexto, Campo } from '../ui/Campos';
import { Encabezado } from '../ui/Encabezado';
import { Cargando, EsqueletoDetalle } from '../ui/Esqueleto';
import { EstadoChip } from '../ui/EstadoChip';
import { LineaTramite } from '../ui/LineaTramite';
import { ErrorEnLinea, MensajeError } from '../ui/MensajeError';
import { Panel } from '../ui/Panel';
import { nombre } from '../utils/formato';
import { NoEncontrada } from './NoEncontrada';

const HECHO: Record<AccionDecision, string> = {
  APROBAR: 'Aprobaste',
  OBSERVAR: 'Observaste',
  RECHAZAR: 'Rechazaste',
};

/** Decidir una solicitud: el resumen, los adjuntos, las clases que se pierden y los tres botones. */
export function BandejaDetalle() {
  const id = Number(useParams().id);
  const consulta = useSolicitud(id);
  const decidir = useDecidir(id);
  const navegar = useNavigate();
  const [comentario, setComentario] = useState('');
  const [errorComentario, setErrorComentario] = useState<string | undefined>();

  if (consulta.isPending) {
    return (
      <Cargando etiqueta="Cargando la solicitud">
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
        titulo="No pudimos cargar la solicitud"
        onReintentar={() => void consulta.refetch()}
      />
    );
  }
  const detalle = consulta.data;
  const espera = detalle.estado === 'ENVIADA' || detalle.estado === 'EN_REVISION';

  function decidirCon(accion: AccionDecision) {
    // El mismo esquema que valida la API: comentario obligatorio para observar y rechazar.
    const resultado = decisionSchema.safeParse({ accion, comentario });
    if (!resultado.success) {
      setErrorComentario(
        accion === 'OBSERVAR'
          ? 'Escribe qué debe corregir: el estudiante lo leerá.'
          : 'Escribe por qué la rechazas: el estudiante lo leerá.',
      );
      document.getElementById('comentario-decision')?.focus();
      return;
    }
    setErrorComentario(undefined);
    decidir.mutate(
      { accion, comentario },
      {
        onSuccess: (nueva) => {
          void navegar('/bandeja', {
            state: { mensaje: `${HECHO[accion]} la solicitud ${nueva.codigo}.` },
          });
        },
      },
    );
  }

  return (
    <>
      <Link
        to="/bandeja"
        className="mb-2 inline-flex min-h-11 items-center gap-2 text-[14px] text-tinta/75 hover:text-tinta"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Bandeja
      </Link>
      <Encabezado
        antetitulo={<span className="tabular-nums">{detalle.codigo}</span>}
        titulo={`${detalle.tipo.nombre} de ${nombre(detalle.solicitante)}`}
        bajada={<EstadoChip estado={detalle.estado} />}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="flex flex-col gap-4">
          <Panel titulo="Clases que se pierden">
            <ClasesAfectadas solicitudId={detalle.id} />
          </Panel>
          <Panel titulo="Lo que pide">
            <Respuestas detalle={detalle} />
          </Panel>
          {detalle.participantes.length > 1 && (
            <Panel titulo="Quiénes van">
              <Participantes detalle={detalle} editable={false} />
            </Panel>
          )}
        </div>

        <div className="flex flex-col gap-4 lg:sticky lg:top-20">
          {espera && (
            <Panel titulo="Tu decisión">
              <div className="flex flex-col gap-3">
                <Campo
                  etiqueta="Comentario"
                  htmlFor="comentario-decision"
                  ayuda="Obligatorio si observas o rechazas."
                  error={errorComentario}
                >
                  {({ id: idCampo, describedBy, invalido }) => (
                    <AreaTexto
                      id={idCampo}
                      rows={3}
                      value={comentario}
                      aria-describedby={describedBy}
                      invalido={invalido}
                      onChange={(e) => {
                        setComentario(e.target.value);
                        setErrorComentario(undefined);
                      }}
                    />
                  )}
                </Campo>
                <Boton
                  variante="aprobar"
                  icono={Check}
                  ancho
                  disabled={decidir.isPending}
                  onClick={() => {
                    decidirCon('APROBAR');
                  }}
                >
                  Aprobar
                </Boton>
                <div className="grid grid-cols-2 gap-2">
                  <Boton
                    variante="observar"
                    icono={MessageSquareWarning}
                    disabled={decidir.isPending}
                    onClick={() => {
                      decidirCon('OBSERVAR');
                    }}
                  >
                    Observar
                  </Boton>
                  <Boton
                    variante="rechazar"
                    icono={X}
                    disabled={decidir.isPending}
                    onClick={() => {
                      decidirCon('RECHAZAR');
                    }}
                  >
                    Rechazar
                  </Boton>
                </div>
                <ErrorEnLinea error={decidir.error} />
              </div>
            </Panel>
          )}
          <Panel titulo="Cómo va">
            <LineaTramite
              pasos={detalle.tipo.pasos}
              firmas={detalle.firmas}
              estado={detalle.estado}
              pasoActual={detalle.pasoActual}
              enviadaEn={detalle.enviadaEn}
              solicitante={nombre(detalle.solicitante)}
            />
          </Panel>
        </div>
      </div>
    </>
  );
}
