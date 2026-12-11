import type { TramiteAplicable } from '@convoca/compartido';
import {
  ArrowLeft,
  Award,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileSignature,
  MapPin,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useEvento, useInscripcion } from '../api/consultas';
import { useSesion } from '../session/useSesion';
import { Boton } from '../ui/Boton';
import { MODALIDADES, TIPOS_EVENTO } from '../ui/catalogos';
import { cx } from '../ui/cx';
import { Cargando, EsqueletoDetalle } from '../ui/Esqueleto';
import { ErrorEnLinea, MensajeError } from '../ui/MensajeError';
import { MarcaOrigen } from '../ui/TarjetaEvento';
import { fechaHora, fechaLarga, hora, plural, precio, rangoFechas } from '../utils/formato';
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
            className="group flex min-h-11 items-center gap-3 rounded-control border border-tinta/12 bg-superficie px-3 py-2.5 transition-[border-color] duration-150 hover:border-tinta/35"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{t.nombre}</span>
              <span className="block text-[14px] text-tinta/75">{t.descripcion}</span>
            </span>
            <ChevronRight
              aria-hidden
              className="size-5 shrink-0 text-tinta/50 group-hover:text-tinta"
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
    <div className="flex gap-3">
      <span className="mt-0.5 text-tinta/60">{icono}</span>
      <div className="min-w-0">
        <dt className="text-[13px] text-tinta/70">{titulo}</dt>
        <dd className="font-medium">{children}</dd>
      </div>
    </div>
  );
}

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
  const lugar =
    evento.modalidad === 'VIRTUAL'
      ? 'En línea'
      : [evento.sede, evento.ciudad, evento.pais].filter(Boolean).join(', ');

  return (
    <article className="flex flex-col gap-6">
      <Link
        to="/cartelera"
        className="inline-flex min-h-11 w-fit items-center gap-2 text-[14px] text-tinta/75 hover:text-tinta"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Volver a la cartelera
      </Link>

      <header className="relative overflow-hidden rounded-tarjeta border border-tinta/12 bg-papel p-4 sm:p-6">
        <span aria-hidden className={cx('absolute inset-y-0 left-0 w-1.5', modalidad.franja)} />
        <p className="text-[12px] font-semibold tracking-wide text-tinta/70 uppercase">
          {TIPOS_EVENTO[evento.tipo]} · {modalidad.texto}
        </p>
        <h1 className="mt-1 text-[26px] sm:text-[34px]">{evento.titulo}</h1>
        <p className="mt-1 text-tinta/75">{evento.organizador}</p>
        <div className="mt-3">
          <MarcaOrigen evento={evento} />
        </div>

        {verificado && (
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            {puedePedir && (
              <Boton
                variante="principal"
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
          </div>
        )}
        {verificado && puedePedir && verTramites && (
          <ListaTramites id="tramites-del-evento" eventoId={evento.id} tramites={evento.tramites} />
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
      </header>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-[1fr_300px]">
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

        <dl className="flex flex-col gap-4 rounded-tarjeta border border-tinta/12 bg-papel p-4">
          <Dato icono={<CalendarDays className="size-5" />} titulo="Cuándo">
            <span className="tabular-nums">{rangoFechas(evento.fechaInicio, evento.fechaFin)}</span>
            <span className="block text-[14px] font-normal text-tinta/70">
              Empieza el {fechaLarga(evento.fechaInicio)} a las {hora(evento.fechaInicio)}
            </span>
          </Dato>
          <Dato icono={<MapPin className="size-5" />} titulo="Dónde">
            {lugar || 'Por confirmar'}
          </Dato>
          <Dato icono={<Ticket className="size-5" />} titulo="Costo">
            {precio(evento.costo, evento.moneda)}
            {evento.inscripcionCierra && (
              <span className="block text-[14px] font-normal text-tinta/70 tabular-nums">
                Inscripción hasta el {fechaHora(evento.inscripcionCierra)}
              </span>
            )}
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
          <Dato icono={<Users className="size-5" />} titulo="De la escuela">
            {plural(evento.inscritos, 'inscrito', 'inscritos')}
          </Dato>
        </dl>
      </div>
    </article>
  );
}
