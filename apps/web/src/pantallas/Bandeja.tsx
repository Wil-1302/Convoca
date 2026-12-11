import { NOMBRES_ROL, type EventoResumen } from '@convoca/compartido';
import { BadgeCheck, CheckCircle2, ChevronRight, Clock3, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useBandeja, useVerificarEvento } from '../api/consultas';
import { useSesion } from '../session/useSesion';
import { Boton, BotonEnlace } from '../ui/Boton';
import { AreaTexto } from '../ui/Campos';
import { Cascada, ElementoCascada } from '../ui/Cascada';
import { cx } from '../ui/cx';
import { Encabezado } from '../ui/Encabezado';
import { Cargando, EsqueletoFila } from '../ui/Esqueleto';
import { EstadoChip } from '../ui/EstadoChip';
import { ErrorEnLinea, MensajeError } from '../ui/MensajeError';
import { TarjetaEvento } from '../ui/TarjetaEvento';
import { Vacio } from '../ui/Vacio';
import { fechaHora, haceCuanto, nombre, plural } from '../utils/formato';

/** Un evento por verificar: la tarjeta y las dos decisiones de dirección. */
function EventoPorVerificar({ evento }: { evento: EventoResumen }) {
  const verificar = useVerificarEvento();
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [falta, setFalta] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <TarjetaEvento evento={evento} />
      {rechazando ? (
        <div className="flex flex-col gap-2 rounded-control border border-tinta/12 bg-papel p-3">
          <label htmlFor={`motivo-${evento.id}`} className="text-[14px] font-medium">
            ¿Por qué no se publica?
          </label>
          <AreaTexto
            id={`motivo-${evento.id}`}
            rows={2}
            value={motivo}
            invalido={falta}
            onChange={(e) => {
              setMotivo(e.target.value);
              setFalta(false);
            }}
          />
          {falta && (
            <p className="text-[13px] text-rechazado">
              Escribe el motivo: quien lo publicó lo verá.
            </p>
          )}
          <div className="flex gap-2">
            <Boton
              variante="rechazar"
              icono={X}
              disabled={verificar.isPending}
              onClick={() => {
                if (!motivo.trim()) setFalta(true);
                else verificar.mutate({ id: evento.id, motivo: motivo.trim() });
              }}
            >
              No publicar
            </Boton>
            <Boton
              variante="fantasma"
              onClick={() => {
                setRechazando(false);
              }}
            >
              Volver
            </Boton>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <Boton
            variante="aprobar"
            icono={BadgeCheck}
            disabled={verificar.isPending}
            onClick={() => {
              verificar.mutate({ id: evento.id });
            }}
            className="flex-1 sm:flex-none"
          >
            {verificar.isPending ? 'Verificando…' : 'Verificar y publicar'}
          </Boton>
          <Boton
            variante="rechazar"
            icono={X}
            onClick={() => {
              setRechazando(true);
            }}
          >
            No publicar
          </Boton>
        </div>
      )}
      <ErrorEnLinea error={verificar.error} />
    </div>
  );
}

/** Lo que me toca firmar y, para dirección, los eventos por verificar (en otra pestaña). */
export function Bandeja() {
  const consulta = useBandeja();
  const { tieneRol } = useSesion();
  const esDirector = tieneRol('DIRECTOR');
  const [parametros, setParametros] = useSearchParams();
  const pestana = esDirector && parametros.get('ver') === 'eventos' ? 'eventos' : 'solicitudes';
  const { state } = useLocation() as { state: { mensaje?: string } | null };
  const navegar = useNavigate();

  const pestanas = [
    { clave: 'solicitudes', texto: 'Por firmar', cuenta: consulta.data?.solicitudes.length },
    ...(esDirector
      ? [
          {
            clave: 'eventos',
            texto: 'Eventos por verificar',
            cuenta: consulta.data?.eventos.length,
          },
        ]
      : []),
  ] as const;

  return (
    <>
      <Encabezado titulo="Bandeja" bajada="Lo que espera tu firma, lo más antiguo primero." />

      {state?.mensaje && (
        <p
          role="status"
          className="mb-4 flex items-center gap-2 rounded-control border border-aprobado/30 bg-aprobado/8 px-3 py-2.5 text-[14px]"
        >
          <CheckCircle2 aria-hidden className="size-4 text-aprobado" />
          <span className="flex-1">{state.mensaje}</span>
          <button
            type="button"
            aria-label="Cerrar el aviso"
            className="inline-flex size-9 items-center justify-center rounded-control hover:bg-tinta/5"
            onClick={() => {
              void navegar('.', { replace: true, state: null });
            }}
          >
            <X aria-hidden className="size-4" />
          </button>
        </p>
      )}

      {pestanas.length > 1 && (
        <div
          role="tablist"
          aria-label="Bandeja"
          className="mb-4 flex gap-1 border-b border-tinta/12"
        >
          {pestanas.map((p) => (
            <button
              key={p.clave}
              type="button"
              role="tab"
              aria-selected={pestana === p.clave}
              onClick={() => {
                setParametros(p.clave === 'eventos' ? { ver: 'eventos' } : {}, { replace: true });
              }}
              className={cx(
                '-mb-px min-h-11 border-b-2 px-3 text-[14px] font-medium',
                pestana === p.clave
                  ? 'border-tinta text-tinta'
                  : 'border-transparent text-tinta/70 hover:text-tinta',
              )}
            >
              {p.texto}
              {p.cuenta !== undefined && (
                <span className="ml-2 rounded-full bg-tinta/8 px-2 py-0.5 text-[12px] tabular-nums">
                  {p.cuenta}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {consulta.isPending ? (
        <Cargando etiqueta="Cargando tu bandeja">
          <div className="flex flex-col gap-3">
            {[0, 1, 2].map((i) => (
              <EsqueletoFila key={i} />
            ))}
          </div>
        </Cargando>
      ) : consulta.isError ? (
        <MensajeError
          error={consulta.error}
          titulo="No pudimos cargar tu bandeja"
          onReintentar={() => void consulta.refetch()}
        />
      ) : pestana === 'eventos' ? (
        consulta.data.eventos.length === 0 ? (
          <Vacio
            ilustracion="sello"
            titulo="No hay eventos por verificar"
            accion={<BotonEnlace to="/cartelera">Ver la cartelera</BotonEnlace>}
          >
            Cuando un estudiante publique un evento, lo verás aquí.
          </Vacio>
        ) : (
          <Cascada className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {consulta.data.eventos.map((e) => (
              <ElementoCascada key={e.id}>
                <EventoPorVerificar evento={e} />
              </ElementoCascada>
            ))}
          </Cascada>
        )
      ) : consulta.data.solicitudes.length === 0 ? (
        <Vacio
          ilustracion="bandeja"
          titulo="Nada por firmar"
          accion={<BotonEnlace to="/cartelera">Ver la cartelera</BotonEnlace>}
        >
          Te avisaremos cuando una solicitud llegue a tu paso.
        </Vacio>
      ) : (
        <Cascada className="flex flex-col gap-3">
          {consulta.data.solicitudes.map((s) => {
            const vencida = s.venceEn !== null && new Date(s.venceEn) < new Date();
            return (
              <ElementoCascada key={s.id}>
                <Link
                  to={`/bandeja/${s.id}`}
                  className="group flex items-center gap-3 rounded-tarjeta border border-tinta/12 bg-papel p-3 transition-[border-color] duration-150 hover:border-tinta/35 sm:p-4"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <p className="text-[12px] font-semibold tracking-wide text-tinta/70 tabular-nums">
                      {s.codigo} · firmas como {NOMBRES_ROL[s.paso.rolAprobador]}
                      {!s.paso.obligatorio && ' (opcional)'}
                    </p>
                    <h2 className="text-[17px]">
                      {s.tipo.nombre} de {nombre(s.solicitante)}
                      {s.participantes > 1 && (
                        <span className="font-normal text-tinta/70">
                          {' '}
                          y {plural(s.participantes - 1, 'compañero', 'compañeros')}
                        </span>
                      )}
                    </h2>
                    {s.evento && (
                      <p className="truncate text-[14px] text-tinta/75">{s.evento.titulo}</p>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <EstadoChip estado={s.estado} />
                      <span className="inline-flex items-center gap-1.5 text-[13px] text-tinta/70">
                        <Clock3 aria-hidden className="size-4" />
                        Espera {haceCuanto(s.esperaDesde)}
                      </span>
                      {s.venceEn && (
                        <span
                          className={cx(
                            'text-[13px] tabular-nums',
                            vencida ? 'font-medium text-rechazado' : 'text-tinta/70',
                          )}
                        >
                          {vencida ? 'Plazo vencido' : `Plazo: ${fechaHora(s.venceEn)}`}
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronRight
                    aria-hidden
                    className="size-5 shrink-0 text-tinta/50 group-hover:text-tinta"
                  />
                </Link>
              </ElementoCascada>
            );
          })}
        </Cascada>
      )}
    </>
  );
}
