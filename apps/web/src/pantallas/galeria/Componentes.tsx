import type { PerfilUsuario } from '@convoca/compartido';
import { ArrowRight, Check, Inbox, MessageSquareWarning, Plus, Send, X } from 'lucide-react';
import { ErrorApi } from '../../api/cliente';
import { Marca, Logos } from '../../layout/Marca';
import {
  BotonMiCuenta,
  BotonSalir,
  NavInferior,
  NavLateral,
  Persona,
} from '../../layout/Navegacion';
import { NAVEGACION } from '../../layout/navegacion';
import { Pie } from '../../layout/Pie';
import { Boton, BotonEnlace } from '../../ui/Boton';
import {
  AreaTexto,
  Campo,
  Casilla,
  EntradaArchivo,
  EntradaFecha,
  EntradaTexto,
  Selector,
} from '../../ui/Campos';
import { Cascada, ElementoCascada } from '../../ui/Cascada';
import { Encabezado } from '../../ui/Encabezado';
import {
  Bloque,
  Cargando,
  EsqueletoDetalle,
  EsqueletoFila,
  EsqueletoTarjetaEvento,
} from '../../ui/Esqueleto';
import { EstadoChip } from '../../ui/EstadoChip';
import { LineaTramite } from '../../ui/LineaTramite';
import { ErrorEnLinea, MensajeError } from '../../ui/MensajeError';
import { Panel } from '../../ui/Panel';
import { SelloConstancia } from '../../ui/SelloConstancia';
import { MarcaOrigen, TarjetaEvento } from '../../ui/TarjetaEvento';
import { Vacio } from '../../ui/Vacio';
import { director, ESTADOS, EVENTOS, FIRMAS, PASOS, tutor } from './datos';
import { Muestra, Rejilla, Rotulo, Seccion } from './piezas';

const PERSONA: PerfilUsuario = {
  id: 1,
  nombres: 'Ana Lucía',
  apellidos: 'Ramos Ticse',
  email: 'estudiante@convoca.test',
  codigoAlumno: '2023200041',
  ciclo: 7,
  telefono: null,
  fotoUrl: null,
  debeCambiarContrasena: false,
  roles: [{ rol: 'ESTUDIANTE', vigenteDesde: '2023-03-01', vigenteHasta: null }],
};

/** Lo que comparten todas las pantallas: marca, navegacion, encabezado, pie. */
export function Estructura() {
  return (
    <Seccion
      id="estructura"
      titulo="Estructura común"
      bajada="El marco de todas las pantallas: fondo con retícula en paralaje, barra superior flotante, navegación lateral (escritorio) o inferior (celular) y pie de la EFPISC."
    >
      <Rejilla>
        <Muestra nombre="Marca" nota="Logos, línea y nombre; lleva al inicio.">
          <Marca />
        </Muestra>
        <Muestra nombre="Logos" nota="En color sobre la tinta; en blanco para el pie.">
          <div className="flex flex-wrap items-center gap-6">
            <Logos alto={56} />
            <Logos alto={56} blanco />
            <Logos alto={24} />
          </div>
        </Muestra>
        <Muestra nombre="NavLateral" nota="Escritorio. La barra cian se desliza al destino activo.">
          <div className="max-w-64 rounded-tarjeta border border-borde bg-superficie p-3">
            <NavLateral items={NAVEGACION} grupo="galeria-lateral" />
          </div>
        </Muestra>
        <Muestra nombre="NavInferior" nota="Celular, capa flotante con desenfoque.">
          <div className="relative overflow-hidden rounded-tarjeta border border-borde">
            <div aria-hidden className="reticula h-20" />
            <NavInferior items={NAVEGACION} grupo="galeria-inferior" />
          </div>
        </Muestra>
        <Muestra
          nombre="Persona · BotonMiCuenta · BotonSalir"
          nota="Pie de la navegación lateral (lleva a Mi cuenta) y botones de la barra del celular."
        >
          <div className="max-w-64">
            <Persona usuario={PERSONA} onSalir={() => undefined} />
          </div>
          <div className="flex gap-1">
            <BotonMiCuenta />
            <BotonSalir onSalir={() => undefined} />
          </div>
        </Muestra>
        <Muestra nombre="Encabezado" nota="Título de pantalla, bajada y acción principal.">
          <Encabezado
            antetitulo="Tus trámites"
            titulo="Mis trámites"
            bajada="Lo que pediste y en qué paso va."
            accion={
              <Boton variante="principal" icono={Plus}>
                Nuevo trámite
              </Boton>
            }
          />
        </Muestra>
        <Muestra nombre="Panel" nota="Sección en tarjeta (capa superficie).">
          <Panel titulo="Datos del evento" id="galeria-panel">
            <p className="text-texto-2">Contenido del panel.</p>
          </Panel>
        </Muestra>
        <Muestra
          ancha
          nombre="Pie"
          nota="Datos de la EFPISC, al final de cada pantalla y del login."
        >
          <Pie />
        </Muestra>
      </Rejilla>
    </Seccion>
  );
}

/** Los componentes de la cara de tramite, en cada estado. */
export function Componentes() {
  return (
    <Seccion
      id="componentes"
      titulo="Componentes"
      bajada="Cada componente en cada estado. Si no está aquí, no existe."
    >
      <div className="flex flex-col gap-10">
        <Muestra ancha nombre="EstadoChip">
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
        </Muestra>

        <Muestra ancha nombre="Boton">
          <div className="flex flex-wrap gap-2">
            <Boton variante="principal" icono={Send}>
              Enviar trámite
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
        </Muestra>

        <Muestra ancha nombre="TarjetaEvento">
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
        </Muestra>

        <Muestra ancha nombre="LineaTramite">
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
                    camposObservados: [],
                    montoAprobado: null,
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
        </Muestra>

        <Muestra ancha nombre="SelloConstancia">
          <div className="flex flex-wrap items-center gap-6">
            <SelloConstancia codigo="HACKATON-2026-000007" fecha="2026-12-05T15:00:00Z" />
            <SelloConstancia codigo="JUSTIFICACION-2026-000001" fecha="2026-12-05T15:00:00Z" />
            <div className="flex flex-col gap-2">
              <EstadoChip estado="APROBADA" />
              <p className="max-w-xs text-[14px] text-texto-2">
                Firmaron todos los pasos. Aprobada por {director.nombres} {director.apellidos}.
              </p>
            </div>
          </div>
        </Muestra>

        <Muestra ancha nombre="Campo">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Campo
              etiqueta="Nombre del equipo"
              obligatorio
              ayuda="Como aparecerá en la constancia."
            >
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
            <div className="grid grid-cols-2 gap-3">
              <Selector compacto aria-label="Tipo (compacto)" defaultValue="">
                <option value="">Todos los tipos</option>
              </Selector>
              <Selector compacto aria-label="Tema (compacto)" defaultValue="">
                <option value="">Todos los temas</option>
              </Selector>
            </div>
            <Campo etiqueta="Propuesta" ayuda="Unas líneas bastan.">
              {({ id, describedBy }) => <AreaTexto id={id} aria-describedby={describedBy} />}
            </Campo>
            <div className="flex flex-col gap-3">
              <Casilla texto="Necesitamos justificación de inasistencias" defaultChecked />
              <Casilla texto="Sin marcar" />
            </div>
            <Campo etiqueta="Constancia de inscripción" obligatorio>
              {({ id }) => (
                <EntradaArchivo id={id} nombreActual={null} onElegir={() => undefined} />
              )}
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
        </Muestra>

        <Muestra ancha nombre="Vacio">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Vacio
              ilustracion="busqueda"
              titulo="No hay eventos con esos filtros"
              accion={<Boton>Quitar filtros</Boton>}
            >
              Prueba con otra modalidad o amplía las fechas.
            </Vacio>
            <Vacio
              ilustracion="tramites"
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
              ilustracion="aldia"
              titulo="Nada por firmar"
              accion={<Boton>Ver la cartelera</Boton>}
            >
              Te avisaremos cuando un trámite llegue a tu paso.
            </Vacio>
            <Vacio
              ilustracion="busqueda"
              titulo="Sin resultados"
              accion={<Boton>Limpiar la búsqueda</Boton>}
            >
              No encontramos nada con esa palabra.
            </Vacio>
          </div>
        </Muestra>

        <Muestra ancha nombre="Bloque · Esqueleto*">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <EsqueletoFila />
            <EsqueletoFila />
            <EsqueletoDetalle />
          </div>
        </Muestra>

        <Muestra ancha nombre="MensajeError · ErrorEnLinea">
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
        </Muestra>
        <Muestra ancha nombre="BotonEnlace · MarcaOrigen · Cargando">
          <div className="flex flex-wrap items-center gap-4">
            <BotonEnlace to="/bandeja" icono={Inbox}>
              Ir a la bandeja
            </BotonEnlace>
            <MarcaOrigen evento={{ fuente: null, estado: 'VERIFICADO' }} />
            <MarcaOrigen
              evento={{
                fuente: null,
                estado: 'VERIFICADO',
                verificadoPor: { id: 1, nombres: 'Carmen', apellidos: 'Rojas Villanueva' },
              }}
            />
            <MarcaOrigen evento={{ fuente: 'Devpost', estado: 'VERIFICADO' }} />
            <MarcaOrigen evento={{ fuente: null, estado: 'PENDIENTE' }} />
            <Cargando etiqueta="Cargando un bloque">
              <Bloque className="h-6 w-32" />
            </Cargando>
          </div>
        </Muestra>
      </div>
    </Seccion>
  );
}
