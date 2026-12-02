import type {
  EstadoSolicitud,
  EventoResumen,
  FirmaSolicitud,
  PasoTramite,
} from '@convoca/compartido';
import { ArrowRight, Check, MessageSquareWarning, Plus, Send, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Logo } from '../layout/Logo';
import { Boton } from '../ui/Boton';
import {
  AreaTexto,
  Campo,
  Casilla,
  EntradaArchivo,
  EntradaFecha,
  EntradaTexto,
  Selector,
} from '../ui/Campos';
import { Cascada, ElementoCascada } from '../ui/Cascada';
import { EsqueletoDetalle, EsqueletoFila, EsqueletoTarjetaEvento } from '../ui/Esqueleto';
import { EstadoChip } from '../ui/EstadoChip';
import { LineaTramite } from '../ui/LineaTramite';
import { ErrorEnLinea, MensajeError } from '../ui/MensajeError';
import { SelloConstancia } from '../ui/SelloConstancia';
import { TarjetaEvento } from '../ui/TarjetaEvento';
import { Vacio } from '../ui/Vacio';
import { ErrorApi } from '../api/cliente';

/**
 * Galeria de componentes en todos sus estados (/ui). Sirve para revisar el sistema visual
 * contra .claude/skills/convoca-ui a 375 y 1280 px. Datos ficticios.
 */

const base: EventoResumen = {
  id: 1,
  titulo: 'Hackatón Andina de Innovación Minera 2026',
  tipo: 'HACKATON',
  modalidad: 'PRESENCIAL',
  organizador: 'Consorcio Tecnológico de la Sierra Central',
  sede: 'Centro de Convenciones',
  ciudad: 'Huancayo',
  fechaInicio: '2026-12-09T13:00:00Z',
  fechaFin: '2026-12-11T23:00:00Z',
  inscripcionCierra: '2026-12-04T04:59:59Z',
  costo: '0.00',
  moneda: 'PEN',
  otorgaCertificado: true,
  requiereViaje: true,
  aficheUrl: null,
  estado: 'VERIFICADO',
  fuente: null,
  etiquetas: ['mineria'],
};

const EVENTOS: EventoResumen[] = [
  base,
  {
    ...base,
    id: 2,
    titulo: 'Global Climate Data Hackathon 2027',
    modalidad: 'VIRTUAL',
    organizador: 'Open Climate Collective',
    sede: null,
    ciudad: null,
    fechaInicio: '2027-01-15T14:00:00Z',
    fechaFin: '2027-01-17T23:00:00Z',
    costo: null,
    moneda: 'USD',
    fuente: 'Devpost',
  },
  {
    ...base,
    id: 3,
    tipo: 'CONGRESO',
    titulo: 'Congreso Peruano de Estudiantes de Computación e Informática 2026',
    modalidad: 'HIBRIDO',
    organizador: 'Red Peruana de Escuelas de Computación',
    sede: 'Auditorio central',
    ciudad: 'Arequipa',
    fechaInicio: '2026-12-14T13:00:00Z',
    fechaFin: '2026-12-16T22:00:00Z',
    costo: '150.00',
    estado: 'PENDIENTE',
  },
];

const PASOS: PasoTramite[] = [
  { orden: 1, rolAprobador: 'TUTOR', obligatorio: true, diasLimite: 3 },
  { orden: 2, rolAprobador: 'SECRETARIA', obligatorio: false, diasLimite: 2 },
  { orden: 3, rolAprobador: 'DIRECTOR', obligatorio: true, diasLimite: 5 },
];
const tutor = { id: 3, nombres: 'Rosa', apellidos: 'Quispe Huamán' };
const director = { id: 5, nombres: 'Julio', apellidos: 'Cárdenas Ríos' };
const FIRMAS: FirmaSolicitud[] = [
  {
    paso: 1,
    decision: 'OBSERVADA',
    comentario: 'Falta la constancia de inscripción del equipo.',
    firmadaEn: '2026-12-01T15:10:00Z',
    aprobador: tutor,
  },
  {
    paso: 1,
    decision: 'APROBADA',
    comentario: null,
    firmadaEn: '2026-12-02T14:00:00Z',
    aprobador: tutor,
  },
  {
    paso: 2,
    decision: 'OMITIDA',
    comentario: 'Sin decisión en 2 días hábiles: el paso opcional se omitió.',
    firmadaEn: '2026-12-04T14:00:00Z',
    aprobador: null,
  },
];

const ESTADOS: EstadoSolicitud[] = [
  'BORRADOR',
  'ENVIADA',
  'EN_REVISION',
  'OBSERVADA',
  'RECHAZADA',
  'APROBADA',
  'EN_CURSO',
  'CERRADA',
];

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-tinta/12 pt-6">
      <h2 className="text-[22px]">{titulo}</h2>
      {children}
    </section>
  );
}

function Rotulo({ children }: { children: ReactNode }) {
  return (
    <p className="text-[12px] font-semibold tracking-wide text-tinta/70 uppercase">{children}</p>
  );
}

export function Galeria() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-9 px-3 py-6 sm:px-6">
      <header className="flex flex-col gap-3">
        <Logo />
        <h1 className="text-[32px]">Galería de componentes</h1>
        <p className="text-tinta/70">Todos los componentes de Convoca en todos sus estados.</p>
      </header>

      <Seccion titulo="EstadoChip">
        <div className="flex flex-wrap gap-2">
          {ESTADOS.map((e) => (
            <EstadoChip key={e} estado={e} />
          ))}
        </div>
        <Rotulo>Eventos</Rotulo>
        <div className="flex flex-wrap gap-2">
          {(['PENDIENTE', 'VERIFICADO', 'RECHAZADO', 'ARCHIVADO'] as const).map((e) => (
            <EstadoChip key={e} estado={e} />
          ))}
        </div>
      </Seccion>

      <Seccion titulo="Botones">
        <div className="flex flex-wrap gap-2">
          <Boton variante="principal" icono={Send}>
            Enviar solicitud
          </Boton>
          <Boton icono={Plus}>Secundario</Boton>
          <Boton variante="fantasma" iconoFinal={ArrowRight}>
            Fantasma
          </Boton>
          <Boton variante="principal" disabled>
            Enviando…
          </Boton>
          <Boton disabled>Desactivado</Boton>
        </div>
        <Rotulo>Decisiones de la bandeja</Rotulo>
        <div className="flex flex-wrap gap-2">
          <Boton variante="aprobar" icono={Check}>
            Aprobar
          </Boton>
          <Boton variante="observar" icono={MessageSquareWarning}>
            Observar
          </Boton>
          <Boton variante="rechazar" icono={X}>
            Rechazar
          </Boton>
        </div>
      </Seccion>

      <Seccion titulo="TarjetaEvento">
        <Cascada className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {EVENTOS.map((e) => (
            <ElementoCascada key={e.id}>
              <TarjetaEvento evento={e} />
            </ElementoCascada>
          ))}
          <ElementoCascada>
            <EsqueletoTarjetaEvento />
          </ElementoCascada>
        </Cascada>
      </Seccion>

      <Seccion titulo="LineaTramite">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Rotulo>En revisión (dirección late)</Rotulo>
            <LineaTramite
              pasos={PASOS}
              firmas={FIRMAS}
              estado="EN_REVISION"
              pasoActual={3}
              enviadaEn="2026-12-01T14:00:00Z"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Rotulo>Observada</Rotulo>
            <LineaTramite
              pasos={PASOS}
              firmas={FIRMAS.slice(0, 1)}
              estado="OBSERVADA"
              pasoActual={1}
              enviadaEn="2026-12-01T14:00:00Z"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Rotulo>Rechazada</Rotulo>
            <LineaTramite
              pasos={PASOS}
              firmas={[
                {
                  paso: 1,
                  decision: 'RECHAZADA',
                  comentario: 'El evento se cruza con los exámenes parciales.',
                  firmadaEn: '2026-12-01T15:10:00Z',
                  aprobador: tutor,
                },
              ]}
              estado="RECHAZADA"
              pasoActual={null}
              enviadaEn="2026-12-01T14:00:00Z"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Rotulo>Borrador</Rotulo>
            <LineaTramite
              pasos={PASOS}
              firmas={[]}
              estado="BORRADOR"
              pasoActual={null}
              enviadaEn={null}
            />
          </div>
        </div>
      </Seccion>

      <Seccion titulo="SelloConstancia">
        <div className="flex flex-wrap items-center gap-6">
          <SelloConstancia codigo="HACKATON-2026-000007" fecha="2026-12-05T15:00:00Z" />
          <SelloConstancia codigo="JUSTIFICACION-2026-000001" fecha="2026-12-05T15:00:00Z" />
          <div className="flex flex-col gap-2">
            <EstadoChip estado="APROBADA" />
            <p className="max-w-xs text-[14px] text-tinta/70">
              Firmaron todos los pasos. Aprobada por {director.nombres} {director.apellidos}.
            </p>
          </div>
        </div>
      </Seccion>

      <Seccion titulo="Campos de formulario">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Campo etiqueta="Nombre del equipo" obligatorio ayuda="Como aparecerá en la constancia.">
            {({ id, describedBy, invalido }) => (
              <EntradaTexto
                id={id}
                aria-describedby={describedBy}
                invalido={invalido}
                placeholder="Los Andinos"
              />
            )}
          </Campo>
          <Campo etiqueta="Nombre del equipo" obligatorio guardado>
            {({ id }) => <EntradaTexto id={id} defaultValue="Los Andinos" />}
          </Campo>
          <Campo etiqueta="Reto elegido" error="Completa este campo" obligatorio>
            {({ id, describedBy, invalido }) => (
              <EntradaTexto id={id} aria-describedby={describedBy} invalido={invalido} />
            )}
          </Campo>
          <Campo etiqueta="Desactivado">
            {({ id }) => <EntradaTexto id={id} disabled defaultValue="No se puede editar" />}
          </Campo>
          <Campo etiqueta="Fecha de salida" obligatorio>
            {({ id }) => <EntradaFecha id={id} defaultValue="2026-12-08" />}
          </Campo>
          <Campo etiqueta="Transporte" obligatorio>
            {({ id }) => (
              <Selector id={id} defaultValue="">
                <option value="" disabled>
                  Elige una opción
                </option>
                <option>Bus de la universidad</option>
                <option>Transporte contratado</option>
              </Selector>
            )}
          </Campo>
          <Campo etiqueta="Propuesta" ayuda="Unas líneas bastan.">
            {({ id, describedBy }) => <AreaTexto id={id} aria-describedby={describedBy} />}
          </Campo>
          <div className="flex flex-col gap-3">
            <Casilla texto="Necesitamos justificación de inasistencias" defaultChecked />
            <Casilla texto="Sin marcar" />
          </div>
          <Campo etiqueta="Constancia de inscripción" obligatorio>
            {({ id }) => <EntradaArchivo id={id} nombreActual={null} onElegir={() => undefined} />}
          </Campo>
          <Campo etiqueta="Constancia de inscripción" obligatorio guardado>
            {({ id }) => (
              <EntradaArchivo
                id={id}
                nombreActual="constancia-los-andinos.pdf"
                onElegir={() => undefined}
                onQuitar={() => undefined}
              />
            )}
          </Campo>
          <Campo etiqueta="Constancia (subiendo)" obligatorio>
            {({ id }) => (
              <EntradaArchivo id={id} nombreActual={null} subiendo onElegir={() => undefined} />
            )}
          </Campo>
          <Campo
            etiqueta="Constancia (con error)"
            obligatorio
            error="Te falta adjuntar la constancia"
          >
            {({ id, describedBy, invalido }) => (
              <EntradaArchivo
                id={id}
                nombreActual={null}
                invalido={invalido}
                describedBy={describedBy}
                onElegir={() => undefined}
              />
            )}
          </Campo>
        </div>
      </Seccion>

      <Seccion titulo="Estados vacíos">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Vacio
            ilustracion="calendario"
            titulo="No hay eventos con esos filtros"
            accion={<Boton>Quitar filtros</Boton>}
          >
            Prueba con otra modalidad o amplía las fechas.
          </Vacio>
          <Vacio
            ilustracion="carpeta"
            titulo="Todavía no tienes trámites"
            accion={
              <Boton variante="principal" icono={Plus}>
                Nuevo trámite
              </Boton>
            }
          >
            Cuando pidas un permiso, aquí verás en qué paso va.
          </Vacio>
          <Vacio
            ilustracion="bandeja"
            titulo="Nada por firmar"
            accion={<Boton>Ver la cartelera</Boton>}
          >
            Te avisaremos cuando una solicitud llegue a tu paso.
          </Vacio>
          <Vacio
            ilustracion="lupa"
            titulo="Sin resultados"
            accion={<Boton>Limpiar la búsqueda</Boton>}
          >
            No encontramos nada con esa palabra.
          </Vacio>
        </div>
      </Seccion>

      <Seccion titulo="Esqueletos">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <EsqueletoFila />
          <EsqueletoFila />
          <EsqueletoDetalle />
        </div>
      </Seccion>

      <Seccion titulo="Errores">
        <MensajeError
          error={new ErrorApi(500, 'ERROR_INTERNO', 'x')}
          onReintentar={() => undefined}
        />
        <MensajeError
          error={new TypeError('Failed to fetch')}
          titulo="No pudimos cargar la cartelera"
        />
        <ErrorEnLinea
          error={
            new ErrorApi(
              400,
              'FECHAS_REQUERIDAS',
              'Indica desde y hasta cuándo no asistirás a clases',
            )
          }
        />
      </Seccion>
    </div>
  );
}
