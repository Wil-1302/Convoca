import type { TramiteAplicable } from '@convoca/compartido';
import {
  ArrowLeft,
  Award,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  FileSignature,
  MapPin,
  Share2,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useEvento, useInscripcion } from '../api/consultas';
import { useSesion } from '../session/useSesion';
import { eventos as apiEventos } from '../api/endpoints';
import { Boton } from '../ui/Boton';
import { CuentaCierre } from '../ui/CuentaCierre';
import { PortadaEvento } from '../ui/PortadaEvento';
import { MODALIDADES, TIPOS_EVENTO } from '../ui/catalogos';
import { cx } from '../ui/cx';
import { Cargando, EsqueletoDetalle } from '../ui/Esqueleto';
import { ErrorEnLinea, MensajeError } from '../ui/MensajeError';
import { MarcaOrigen } from '../ui/TarjetaEvento';
import { urlMapa, urlWhatsApp } from '../utils/eventos';
import { cifra, fechaLarga, hora, precio, rangoFechas } from '../utils/formato';
import { NoEncontrada } from './NoEncontrada';
import { ErrorApi } from '../api/cliente';

/** Los tramites que se piden desde este evento (vienen de la API: son datos). */
function ListaTramites({
  id,
  eventoId,
  tramites,
}: {
  id: string;
  eventoId: number;
  tramites: TramiteAplicable[];
}) {
  return (
    <ul id={id} className="mt-3 flex flex-col gap-2">
      {tramites.map((t) => (
        <li key={t.codigo}>
          <Link
            to={`/tramites/nuevo?tipo=${t.codigo}&evento=${eventoId}`}
            className="group flex min-h-11 items-center gap-3 rounded-control border border-borde bg-superficie px-3 py-2.5 transition-[border-color] duration-150 hover:border-borde-fuerte"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{t.nombre}</span>
              <span className="block text-[14px] text-texto-2">{t.descripcion}</span>
            </span>
            <ChevronRight
              aria-hidden
              className="size-5 shrink-0 text-texto-3 group-hover:text-texto"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Dato({
  icono,
  titulo,
  children,
}: {
  icono: ReactNode;
  titulo: string;
  children: ReactNode;
}) {
  return (
    // dt y dd van directo en el div (lo unico que admite un dl entre ellos); el icono ocupa
    // las dos filas de la rejilla a la izquierda.
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
      <span aria-hidden className="row-span-2 mt-0.5 text-texto-2">
        {icono}
      </span>
      <dt className="text-[13px] text-texto-2">{titulo}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

const claseEnlaceAccion =
  'se-presiona inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-borde-fuerte bg-elevada px-4 text-[15px] font-medium hover:bg-texto/8';

export function Evento() {
  const id = Number(useParams().id);
  const consulta = useEvento(id);
  const inscripcion = useInscripcion(id);
  const { tieneRol } = useSesion();
  const [verTramites, setVerTramites] = useState(false);

  if (consulta.isPending) {
    return (
      <Cargando etiqueta="Cargando el evento">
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
        titulo="No pudimos cargar el evento"
        onReintentar={() => void consulta.refetch()}
      />
    );
  }

  const evento = consulta.data;
  const modalidad = MODALIDADES[evento.modalidad];
  const puedePedir = tieneRol('ESTUDIANTE') && evento.tramites.length > 0;
  const verificado = evento.estado === 'VERIFICADO';
  const cerrada =
    evento.inscripcionCierra !== null && new Date(evento.inscripcionCierra) < new Date();
  const virtual = evento.modalidad === 'VIRTUAL';
  const lugar = virtual
    ? 'En línea'
    : [evento.sede, evento.ciudad, evento.pais].filter(Boolean).join(', ');
  const conMapa = !virtual && Boolean(evento.sede ?? evento.ciudad);

  return (
    <article className="flex flex-col gap-6">
      <Link
        to="/cartelera"
        className="inline-flex min-h-11 w-fit items-center gap-2 text-[14px] text-texto-2 hover:text-texto"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Volver a la cartelera
      </Link>

      <header className="overflow-hidden rounded-tarjeta border border-borde bg-superficie">
        <div className="relative">
          <PortadaEvento evento={evento} prioridad rotulo={false} />
          <span aria-hidden className={cx('absolute inset-x-0 bottom-0 h-1', modalidad.franja)} />
        </div>
        <div className="p-4 sm:p-6">
          <p className="text-[12px] font-semibold tracking-wide text-texto-2 uppercase">
            {TIPOS_EVENTO[evento.tipo]} · {modalidad.texto}
          </p>
          <h1 className="mt-1 text-[26px] sm:text-[34px]">{evento.titulo}</h1>
          <p className="mt-1 text-texto-2">Organiza {evento.organizador}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <MarcaOrigen evento={evento} />
            {verificado && (
              <span className="inline-flex items-center gap-1.5 text-[13px] text-texto-2">
                <Users aria-hidden className="size-4 text-texto-3" />
                {evento.estudiantesInscritos === 0 ? (
                  <span>Sé el primero de la EFPISC en inscribirte</span>
                ) : (
                  <span>
                    <span className="font-cifra font-medium text-texto tabular-nums">
                      {cifra(evento.estudiantesInscritos)}
                    </span>{' '}
                    {evento.estudiantesInscritos === 1
                      ? 'estudiante de la EFPISC ya se inscribió'
                      : 'estudiantes de la EFPISC ya se inscribieron'}
                  </span>
                )}
              </span>
            )}
          </div>

          {verificado && (
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {evento.inscrito ? (
                <Boton
                  icono={Check}
                  onClick={() => {
                    inscripcion.mutate(false);
                  }}
                  disabled={inscripcion.isPending}
                  aria-label="Ya estás inscrito. Cancelar la inscripción"
                >
                  {inscripcion.isPending ? 'Cancelando…' : 'Inscrito · cancelar'}
                </Boton>
              ) : (
                <Boton
                  variante="principal"
                  icono={Ticket}
                  onClick={() => {
                    inscripcion.mutate(true);
                  }}
                  disabled={inscripcion.isPending || cerrada}
                >
                  {cerrada
                    ? 'Inscripción cerrada'
                    : inscripcion.isPending
                      ? 'Inscribiendo…'
                      : 'Inscribirme'}
                </Boton>
              )}
              {puedePedir && (
                <Boton
                  icono={FileSignature}
                  aria-expanded={verTramites}
                  aria-controls="tramites-del-evento"
                  onClick={() => {
                    setVerTramites((v) => !v);
                  }}
                >
                  Hacer un trámite
                  <ChevronDown
                    aria-hidden
                    className={cx(
                      'size-4 transition-transform duration-150',
                      verTramites && 'rotate-180',
                    )}
                  />
                </Boton>
              )}
              <a href={apiEventos.urlCalendario(evento.id)} download className={claseEnlaceAccion}>
                <CalendarPlus aria-hidden className="size-[18px]" />
                Agregar a mi calendario
              </a>
              <a
                href={urlWhatsApp(evento, window.location.origin)}
                target="_blank"
                rel="noreferrer"
                className={claseEnlaceAccion}
              >
                <Share2 aria-hidden className="size-[18px]" />
                Compartir por WhatsApp
              </a>
            </div>
          )}
          {verificado && puedePedir && verTramites && (
            <ListaTramites
              id="tramites-del-evento"
              eventoId={evento.id}
              tramites={evento.tramites}
            />
          )}
          {!verificado && (
            <p className="mt-4 rounded-control border border-observado/35 bg-observado/8 p-3 text-[14px]">
              {evento.estado === 'RECHAZADO'
                ? `Dirección no lo publicó: ${evento.motivoRechazo ?? 'sin motivo'}`
                : 'Este evento aún no aparece en la cartelera: espera que dirección lo verifique.'}
            </p>
          )}
          <div className="mt-2">
            <ErrorEnLinea error={inscripcion.error} />
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3">
            <h2 className="text-[20px]">De qué se trata</h2>
            <p className="whitespace-pre-line">{evento.descripcion}</p>
            {evento.urlOficial && (
              <a
                href={evento.urlOficial}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 w-fit items-center gap-2 font-medium text-apoyo underline-offset-4 hover:underline"
              >
                Página oficial del evento
                <ExternalLink aria-hidden className="size-4" />
              </a>
            )}
          </section>
          {evento.requisitos && (
            <section className="flex flex-col gap-3">
              <h2 className="flex items-center gap-2 text-[20px]">
                <ClipboardList aria-hidden className="size-5 text-texto-3" />
                Requisitos
              </h2>
              <p className="whitespace-pre-line">{evento.requisitos}</p>
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-4">
          {evento.inscripcionCierra && <CuentaCierre cierre={evento.inscripcionCierra} />}
          <dl className="flex flex-col gap-4 rounded-tarjeta border border-borde bg-superficie p-4">
            <Dato icono={<CalendarDays className="size-5" />} titulo="Cuándo">
              <span className="tabular-nums">
                {rangoFechas(evento.fechaInicio, evento.fechaFin)}
              </span>
              <span className="block text-[14px] font-normal text-texto-2">
                Empieza el {fechaLarga(evento.fechaInicio)} a las{' '}
                <span className="tabular-nums">{hora(evento.fechaInicio)}</span>
              </span>
            </Dato>
            <Dato icono={<MapPin className="size-5" />} titulo="Dónde">
              {lugar || 'Por confirmar'}
              {conMapa && (
                <a
                  href={urlMapa(lugar)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-11 w-fit items-center gap-1.5 text-[14px] font-medium text-apoyo underline-offset-4 hover:underline"
                >
                  Ver en el mapa
                  <ExternalLink aria-hidden className="size-3.5" />
                </a>
              )}
            </Dato>
            <Dato icono={<Ticket className="size-5" />} titulo="Costo">
              {precio(evento.costo, evento.moneda)}
            </Dato>
            {evento.premio && (
              <Dato icono={<Trophy className="size-5" />} titulo="Premio">
                {evento.premio}
              </Dato>
            )}
            {evento.otorgaCertificado && (
              <Dato icono={<Award className="size-5" />} titulo="Certificado">
                Otorga certificado de participación
              </Dato>
            )}
          </dl>
        </aside>
      </div>
    </article>
  );
}
