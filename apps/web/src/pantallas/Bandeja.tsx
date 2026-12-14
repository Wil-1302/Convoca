import { ROLES_VERIFICADORES, type SolicitudEnBandeja } from '@convoca/compartido';
import { CheckCircle2, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useBandeja } from '../api/consultas';
import { useSesion } from '../session/useSesion';
import { Boton, BotonEnlace } from '../ui/Boton';
import { EntradaTexto, Selector } from '../ui/Campos';
import { Cascada, ElementoCascada } from '../ui/Cascada';
import { cx } from '../ui/cx';
import { Encabezado } from '../ui/Encabezado';
import { Cargando, EsqueletoFila } from '../ui/Esqueleto';
import { FilaBandeja } from '../ui/FilaBandeja';
import { MensajeError } from '../ui/MensajeError';
import { Vacio } from '../ui/Vacio';
import { nombre, plural } from '../utils/formato';
import { VerificarEvento } from './bandeja/VerificarEvento';

/** Minusculas y sin tildes, para buscar "Nuñez" con "nunez". */
const normal = (texto: string): string => texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function coincide(s: SolicitudEnBandeja, busqueda: string): boolean {
  if (!busqueda) return true;
  return normal(`${nombre(s.solicitante)} ${s.codigoAlumno ?? ''} ${s.codigo}`).includes(
    normal(busqueda),
  );
}

/** Lo que espera mi firma, lo que mas espera primero; y para quien verifica, los eventos. */
export function Bandeja() {
  const consulta = useBandeja();
  const { tieneRol } = useSesion();
  const verifica = tieneRol(...ROLES_VERIFICADORES);
  const [parametros, setParametros] = useSearchParams();
  const pestana = verifica && parametros.get('ver') === 'eventos' ? 'eventos' : 'solicitudes';
  const { state } = useLocation() as { state: { mensaje?: string } | null };
  const navegar = useNavigate();
  const [tipo, setTipo] = useState('');
  const [busqueda, setBusqueda] = useState('');

  const solicitudes = useMemo(
    () =>
      [...(consulta.data?.solicitudes ?? [])].sort(
        (a, b) => new Date(a.esperaDesde).getTime() - new Date(b.esperaDesde).getTime(),
      ),
    [consulta.data],
  );
  const tipos = useMemo(
    () =>
      [...new Map(solicitudes.map((s) => [s.tipo.codigo, s.tipo.nombre]))].sort((a, b) =>
        a[1].localeCompare(b[1], 'es'),
      ),
    [solicitudes],
  );
  const visibles = solicitudes.filter(
    (s) => (!tipo || s.tipo.codigo === tipo) && coincide(s, busqueda.trim()),
  );
  const filtrando = tipo !== '' || busqueda.trim() !== '';

  const pestanas = [
    { clave: 'solicitudes', texto: 'Por firmar', cuenta: consulta.data?.solicitudes.length },
    ...(verifica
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
      <Encabezado titulo="Bandeja" bajada="Lo que espera tu firma, lo que más espera primero." />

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
            className="inline-flex size-11 items-center justify-center rounded-control hover:bg-texto/5"
            onClick={() => {
              void navegar('.', { replace: true, state: null });
            }}
          >
            <X aria-hidden className="size-4" />
          </button>
        </p>
      )}

      {pestanas.length > 1 && (
        <div role="tablist" aria-label="Bandeja" className="mb-4 flex gap-1 border-b border-borde">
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
                  ? 'border-acento text-texto'
                  : 'border-transparent text-texto-2 hover:text-texto',
              )}
            >
              {p.texto}
              {p.cuenta !== undefined && (
                <span className="ml-2 rounded-full bg-texto/8 px-2 py-0.5 font-cifra text-[12px] tabular-nums">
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
            ilustracion="aldia"
            titulo="No hay eventos por verificar"
            accion={<BotonEnlace to="/cartelera">Ver la cartelera</BotonEnlace>}
          >
            Cuando alguien publique un evento, lo verás aquí antes que nadie.
          </Vacio>
        ) : (
          <Cascada className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {consulta.data.eventos.map((e) => (
              <ElementoCascada key={e.id}>
                <VerificarEvento evento={e} />
              </ElementoCascada>
            ))}
          </Cascada>
        )
      ) : solicitudes.length === 0 ? (
        <Vacio
          ilustracion="aldia"
          titulo="Estás al día"
          accion={<BotonEnlace to="/">Volver al inicio</BotonEnlace>}
        >
          No hay nada esperando tu firma. Te avisaremos cuando llegue una solicitud a tu paso.
        </Vacio>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative flex-1">
              <span className="sr-only">Buscar por estudiante o código</span>
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-texto-3"
              />
              <EntradaTexto
                type="search"
                value={busqueda}
                placeholder="Estudiante, código de alumno o de solicitud"
                className="pl-9"
                onChange={(e) => {
                  setBusqueda(e.target.value);
                }}
              />
            </label>
            {tipos.length > 1 && (
              <label className="sm:w-64">
                <span className="sr-only">Tipo de trámite</span>
                <Selector
                  value={tipo}
                  onChange={(e) => {
                    setTipo(e.target.value);
                  }}
                >
                  <option value="">Todos los tipos</option>
                  {tipos.map(([codigo, texto]) => (
                    <option key={codigo} value={codigo}>
                      {texto}
                    </option>
                  ))}
                </Selector>
              </label>
            )}
          </div>
          <p className="text-[13px] text-texto-2" aria-live="polite">
            {filtrando
              ? `${plural(visibles.length, 'coincide', 'coinciden')} de ${solicitudes.length}`
              : `${plural(solicitudes.length, 'solicitud espera', 'solicitudes esperan')} tu firma`}
          </p>
          {visibles.length === 0 ? (
            <Vacio
              ilustracion="busqueda"
              titulo="Nada coincide"
              accion={
                <Boton
                  variante="secundario"
                  onClick={() => {
                    setTipo('');
                    setBusqueda('');
                  }}
                >
                  Quitar los filtros
                </Boton>
              }
            >
              Prueba con otro nombre, código o tipo.
            </Vacio>
          ) : (
            <Cascada className="flex flex-col gap-3">
              {visibles.map((s) => (
                <ElementoCascada key={s.id}>
                  <FilaBandeja solicitud={s} />
                </ElementoCascada>
              ))}
            </Cascada>
          )}
        </div>
      )}
    </>
  );
}
