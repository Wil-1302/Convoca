import {
  NOMBRES_ROL,
  camposObservables,
  type AccionDecision,
  type DetalleSolicitud,
} from '@convoca/compartido';
import { ArrowLeft, Check, MessageSquareWarning, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ErrorApi } from '../api/cliente';
import { useClasesAfectadas, useDecidir, useSolicitud } from '../api/consultas';
import { ClasesAfectadas } from '../tramites/ClasesAfectadas';
import { etiquetasDe, pasosDelFormulario } from '../tramites/pasos';
import { Participantes } from '../tramites/Participantes';
import { Respuestas } from '../tramites/Respuestas';
import { BarraAccion } from '../ui/BarraAccion';
import { Boton } from '../ui/Boton';
import { cx } from '../ui/cx';
import { DialogoDecision, type MontoDecision } from '../ui/DialogoDecision';
import { Encabezado } from '../ui/Encabezado';
import { Cargando, EsqueletoDetalle } from '../ui/Esqueleto';
import { EstadoChip } from '../ui/EstadoChip';
import { HistorialObservaciones, type EntradaHistorial } from '../ui/HistorialObservaciones';
import { LineaTramite } from '../ui/LineaTramite';
import { MensajeError } from '../ui/MensajeError';
import { Panel } from '../ui/Panel';
import { ResumenSolicitud } from '../ui/ResumenSolicitud';
import { nombre, precio, rangoFechas } from '../utils/formato';
import { NoEncontrada } from './NoEncontrada';

const HECHO: Record<AccionDecision, string> = {
  APROBAR: 'Aprobaste',
  OBSERVAR: 'Observaste',
  RECHAZAR: 'Rechazaste',
};

const TECLAS: Record<string, AccionDecision> = { a: 'APROBAR', o: 'OBSERVAR', r: 'RECHAZAR' };

/** Lo que este paso puede aprobar: hasta lo pedido y hasta lo que aprobo el paso anterior. */
function montoDe(detalle: DetalleSolicitud): MontoDecision | null {
  if (!detalle.tipo.permiteMonto || detalle.montoSolicitado === null) return null;
  const solicitado = Number(detalle.montoSolicitado);
  const anterior = detalle.firmas.filter((f) => f.montoAprobado !== null).at(-1)?.montoAprobado;
  return {
    solicitado,
    tope: anterior ? Math.min(solicitado, Number(anterior)) : solicitado,
  };
}

/** Observaciones y reenvios, para ver las idas y vueltas. */
function historialDe(detalle: DetalleSolicitud): EntradaHistorial[] {
  const etiquetas = etiquetasDe(detalle.tipo);
  return [
    ...detalle.firmas
      .filter((f) => f.decision === 'OBSERVADA')
      .map((f): EntradaHistorial => ({
        tipo: 'observacion',
        cuando: f.firmadaEn,
        quien: f.aprobador ? nombre(f.aprobador) : 'Quien la revisó',
        rol: NOMBRES_ROL[
          detalle.tipo.pasos.find((p) => p.orden === f.paso)?.rolAprobador ?? 'DIRECTOR'
        ],
        comentario: f.comentario,
        campos: f.camposObservados.map((c) => etiquetas[c] ?? c),
      })),
    ...detalle.reenvios.map((r): EntradaHistorial => ({ tipo: 'reenvio', cuando: r.reenviadaEn })),
  ];
}

/** ¿El foco esta escribiendo? Entonces A, O y R son letras, no atajos. */
function escribiendo(objetivo: EventTarget | null): boolean {
  return (
    objetivo instanceof HTMLElement &&
    (objetivo.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(objetivo.tagName))
  );
}

/**
 * Decidir una solicitud, pensado para quien firma muchas y con poco tiempo:
 * - Arriba, el resumen (quien, que, para cuando, cuantas clases pierde).
 * - Las respuestas por paso del formulario, con los adjuntos en vista previa.
 * - Al lado, la linea de firmas (que dijo cada quien) y las observaciones con sus reenvios.
 * - Aprobar, Observar y Rechazar: fijos abajo en el movil; en escritorio, en el panel y con
 *   los atajos A, O y R. Cada uno abre su confirmacion.
 */
export function BandejaDetalle() {
  const id = Number(useParams().id);
  const consulta = useSolicitud(id);
  const decidir = useDecidir(id);
  const navegar = useNavigate();
  const [accion, setAccion] = useState<AccionDecision | null>(null);
  const espera = consulta.data?.estado === 'ENVIADA' || consulta.data?.estado === 'EN_REVISION';
  const clases = useClasesAfectadas(id, consulta.isSuccess);

  useEffect(() => {
    if (!espera) return;
    const alPulsar = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || escribiendo(e.target)) return;
      if (document.querySelector('dialog[open]')) return;
      const elegida = TECLAS[e.key.toLowerCase()];
      if (!elegida) return;
      e.preventDefault();
      decidir.reset();
      setAccion(elegida);
    };
    window.addEventListener('keydown', alPulsar);
    return () => {
      window.removeEventListener('keydown', alPulsar);
    };
  }, [espera, decidir]);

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
  const pasos = pasosDelFormulario(detalle.tipo);
  const monto = montoDe(detalle);
  const cuando =
    detalle.fechaSalida && detalle.fechaRetorno
      ? rangoFechas(detalle.fechaSalida, detalle.fechaRetorno)
      : detalle.evento
        ? rangoFechas(detalle.evento.fechaInicio, detalle.evento.fechaFin)
        : null;
  const abrir = (cual: AccionDecision) => {
    decidir.reset();
    setAccion(cual);
  };

  const botones = (movil: boolean) => (
    <>
      <Boton
        variante="aprobar"
        icono={Check}
        onClick={() => {
          abrir('APROBAR');
        }}
        aria-keyshortcuts={movil ? undefined : 'A'}
        className={movil ? 'min-w-0 flex-1 gap-1.5! px-2!' : undefined}
        ancho={!movil}
      >
        Aprobar
        {!movil && <Tecla oculta>A</Tecla>}
      </Boton>
      <Boton
        variante="observar"
        icono={MessageSquareWarning}
        onClick={() => {
          abrir('OBSERVAR');
        }}
        aria-keyshortcuts={movil ? undefined : 'O'}
        className={movil ? 'min-w-0 flex-1 gap-1.5! px-2!' : undefined}
        ancho={!movil}
      >
        Observar
        {!movil && <Tecla oculta>O</Tecla>}
      </Boton>
      <Boton
        variante="rechazar"
        icono={X}
        onClick={() => {
          abrir('RECHAZAR');
        }}
        aria-keyshortcuts={movil ? undefined : 'R'}
        className={movil ? 'min-w-0 flex-1 gap-1.5! px-2!' : undefined}
        ancho={!movil}
      >
        Rechazar
        {!movil && <Tecla oculta>R</Tecla>}
      </Boton>
    </>
  );

  return (
    <>
      <Link
        to="/bandeja"
        className="mb-2 inline-flex min-h-11 items-center gap-2 text-[14px] text-texto-2 hover:text-texto"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Bandeja
      </Link>
      <Encabezado
        antetitulo={<span className="font-cifra tracking-[0.04em]">{detalle.codigo}</span>}
        titulo={`${detalle.tipo.nombre} de ${nombre(detalle.solicitante)}`}
        bajada={<EstadoChip estado={detalle.estado} />}
      />

      <div className="flex flex-col gap-4">
        <ResumenSolicitud
          quien={nombre(detalle.solicitante)}
          acompanantes={detalle.participantes.length - 1}
          que={detalle.tipo.nombre}
          evento={detalle.evento?.titulo ?? null}
          cuando={cuando}
          clases={
            clases.data
              ? { ...clases.data.total, sinHorario: clases.data.sinHorario }
              : clases.isError
                ? { clases: 0, cursos: 0 }
                : undefined
          }
          monto={detalle.montoSolicitado ? `Pide ${precio(detalle.montoSolicitado, 'PEN')}` : null}
        />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px] lg:items-start">
          <div className="flex min-w-0 flex-col gap-4">
            {pasos.includes('datos') && (
              <Panel titulo="Datos">
                <Respuestas detalle={detalle} paso="datos" />
              </Panel>
            )}
            {pasos.includes('participantes') && (
              <Panel titulo="Participantes">
                <Participantes detalle={detalle} editable={false} />
              </Panel>
            )}
            {pasos.includes('documentos') && (
              <Panel titulo="Documentos">
                <Respuestas detalle={detalle} paso="documentos" />
              </Panel>
            )}
            {/* Sin fechas no hay clases que calcular (el resumen ya lo dice). */}
            {cuando !== null && (
              <Panel titulo="Clases que se pierden">
                <ClasesAfectadas solicitudId={detalle.id} />
              </Panel>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-20">
            {espera && (
              <div className="hidden md:block">
                <Panel titulo="Tu decisión">
                  <div className="flex flex-col gap-2">
                    {botones(false)}
                    <p className="text-[12px] text-texto-2">
                      Atajos: <Tecla>A</Tecla> aprobar, <Tecla>O</Tecla> observar, <Tecla>R</Tecla>{' '}
                      rechazar. Siempre te pedimos confirmar.
                    </p>
                  </div>
                </Panel>
              </div>
            )}
            <Panel titulo="Firmas">
              <LineaTramite
                pasos={detalle.tipo.pasos}
                firmas={detalle.firmas}
                estado={detalle.estado}
                pasoActual={detalle.pasoActual}
                enviadaEn={detalle.enviadaEn}
                solicitante={nombre(detalle.solicitante)}
                etiquetas={etiquetasDe(detalle.tipo)}
              />
            </Panel>
            <Panel titulo="Observaciones">
              <HistorialObservaciones entradas={historialDe(detalle)} />
            </Panel>
          </div>
        </div>
      </div>

      {espera && (
        <BarraAccion soloMovil extendida>
          {botones(true)}
        </BarraAccion>
      )}

      <DialogoDecision
        accion={accion}
        campos={camposObservables(detalle.tipo)}
        monto={monto}
        enviando={decidir.isPending}
        error={decidir.error}
        onCerrar={() => {
          setAccion(null);
        }}
        onConfirmar={(decision) => {
          decidir.mutate(decision, {
            onSuccess: (nueva) => {
              setAccion(null);
              void navegar('/bandeja', {
                state: { mensaje: `${HECHO[decision.accion]} el trámite ${nueva.codigo}.` },
              });
            },
          });
        }}
      />
    </>
  );
}

/** Una tecla del atajo, en monoespaciada. Solo en escritorio (en el movil no hay teclado). */
function Tecla({ children, oculta = false }: { children: string; oculta?: boolean }) {
  return (
    <kbd
      // Dentro de un boton, la tecla no es parte de su nombre (lo dice aria-keyshortcuts).
      aria-hidden={oculta || undefined}
      className={cx(
        'hidden rounded-[4px] border border-current/30 px-1.5 font-cifra text-[11px] leading-5 opacity-80 md:inline-block',
        oculta && 'ml-auto',
      )}
    >
      {children}
    </kbd>
  );
}
