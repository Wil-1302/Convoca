import { useState } from 'react';
import { CalendarioEventos, SelectorVista, type VistaCartelera } from '../../ui/CalendarioEventos';
import { Campo, EntradaTexto } from '../../ui/Campos';
import { CuentaCierre } from '../../ui/CuentaCierre';
import { EntradaPortada } from '../../ui/EntradaPortada';
import { EsqueletoEventoDestacado, EventoDestacado } from '../../ui/EventoDestacado';
import { MarcaCierre } from '../../ui/MarcaCierre';
import { PortadaEvento, PortadaGenerada } from '../../ui/PortadaEvento';
import { hoyEnLima } from '../../utils/formato';
import { CIERRES_DE_MUESTRA, EVENTOS_CARTELERA, PORTADA_ROTA } from './datos';
import { Muestra, Rotulo, Seccion } from './piezas';

const [conAncha, hibrida, , conLogo] = EVENTOS_CARTELERA;

/** Cartelera y detalle de evento: portadas, marcas de cierre, destacado, calendario y formulario. */
export function Cartelera() {
  const [vista, setVista] = useState<VistaCartelera>('lista');
  const [mes, setMes] = useState(() => hoyEnLima().slice(0, 7));
  const [portadaElegida, setPortadaElegida] = useState<string>('sin portada');

  return (
    <Seccion
      id="cartelera"
      titulo="Cartelera"
      bajada="La entrada de Convoca (se comparte en los grupos): qué es, cuándo es y hasta cuándo hay inscripción, en dos segundos."
    >
      <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
        <Muestra
          ancha
          nombre="PortadaGenerada"
          nota="Sin imagen: un patrón propio por tipo, en el color de la modalidad, con un solo trazo cian. Dos eventos del mismo tipo nunca se ven iguales (la semilla es el evento)."
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {EVENTOS_CARTELERA.slice(1).map((e) => (
              <div key={e.id} className="overflow-hidden rounded-tarjeta border border-borde">
                <PortadaGenerada evento={e} conTitulo />
              </div>
            ))}
            {hibrida && (
              <div className="overflow-hidden rounded-tarjeta border border-borde">
                <PortadaGenerada
                  evento={{ ...hibrida, id: 999, titulo: 'Otra hackatón híbrida' }}
                  conTitulo
                />
              </div>
            )}
          </div>
        </Muestra>

        <Muestra
          nombre="PortadaEvento"
          nota="Con portada subida (1200 × 630), con el logo cuadrado de la fuente sobre la generada, y con una imagen que no carga."
        >
          <div className="flex flex-col gap-3">
            {conAncha && (
              <div className="overflow-hidden rounded-tarjeta border border-borde">
                <PortadaEvento evento={conAncha} />
              </div>
            )}
            {conLogo && (
              <div className="overflow-hidden rounded-tarjeta border border-borde">
                <PortadaEvento evento={conLogo} />
              </div>
            )}
            {conLogo && (
              <div className="overflow-hidden rounded-tarjeta border border-borde">
                <PortadaEvento evento={{ ...conLogo, id: 998, portada: PORTADA_ROTA }} conTitulo />
              </div>
            )}
          </div>
        </Muestra>

        <Muestra
          nombre="MarcaCierre"
          nota="Solo con 7 días o menos. Con menos de 48 h cuenta en horas y brilla, mientras se ve."
        >
          <div className="flex flex-col items-start gap-2">
            <Rotulo>Faltan 6 días</Rotulo>
            <MarcaCierre cierre={CIERRES_DE_MUESTRA.seisDias} />
            <Rotulo>Faltan 3 días</Rotulo>
            <MarcaCierre cierre={CIERRES_DE_MUESTRA.tresDias} />
            <Rotulo>Faltan 30 h (vivo)</Rotulo>
            <MarcaCierre cierre={CIERRES_DE_MUESTRA.treintaHoras} />
            <Rotulo>Menos de 1 h (vivo)</Rotulo>
            <MarcaCierre cierre={CIERRES_DE_MUESTRA.minutos} />
            <Rotulo>Faltan 20 días o ya cerró: no se muestra</Rotulo>
            <MarcaCierre cierre={CIERRES_DE_MUESTRA.lejana} />
          </div>
        </Muestra>

        <Muestra
          nombre="CuentaCierre"
          nota="El detalle del evento. Hora de Lima. Con menos de 48 h cuenta segundos y brilla."
        >
          <div className="flex flex-col gap-3">
            <CuentaCierre cierre={CIERRES_DE_MUESTRA.seisDias} />
            <CuentaCierre cierre={CIERRES_DE_MUESTRA.treintaHoras} />
            <CuentaCierre cierre={CIERRES_DE_MUESTRA.cerrada} />
          </div>
        </Muestra>

        <Muestra
          ancha
          nombre="EventoDestacado"
          nota="Arriba de la cartelera: el verificado que antes cierra. Con su esqueleto."
        >
          <div className="flex flex-col gap-4">
            {conAncha && <EventoDestacado evento={conAncha} />}
            {conLogo && <EventoDestacado evento={conLogo} />}
            <EsqueletoEventoDestacado />
          </div>
        </Muestra>

        <Muestra nombre="SelectorVista" nota="Lista o calendario; vive en la URL (?vista=).">
          <SelectorVista vista={vista} onCambiar={setVista} />
        </Muestra>

        <Muestra
          nombre="Campo · revisar"
          nota="Un valor que se llenó solo (p. ej. una IA leyó el afiche): «Revisar» hasta que la persona lo cambia."
        >
          <Campo etiqueta="Cierre de inscripción" revisar>
            {({ id }) => <EntradaTexto id={id} defaultValue="2027-01-09T23:59" />}
          </Campo>
        </Muestra>

        <Muestra
          ancha
          nombre="CalendarioEventos"
          nota="Hecho a mano. Desde 768 px, el mes; en el celular, la agenda de los días con eventos. Con carga y sin eventos."
        >
          <CalendarioEventos mes={mes} eventos={EVENTOS_CARTELERA} onCambiarMes={setMes} />
          <Rotulo>Cargando</Rotulo>
          <CalendarioEventos mes={mes} eventos={[]} cargando onCambiarMes={setMes} />
        </Muestra>

        <Muestra
          ancha
          nombre="EntradaPortada"
          nota="Recorta a 1200 × 630 y reduce en el navegador (canvas), con un control para mover el encuadre. Lo que se ve es lo que se sube."
        >
          <div className="max-w-xl">
            <EntradaPortada
              onCambio={(archivo) => {
                setPortadaElegida(
                  archivo
                    ? `${archivo.type}, ${Math.round(archivo.size / 1024)} KB`
                    : 'sin portada',
                );
              }}
            />
            <p className="mt-2 font-cifra text-[12px] text-texto-2">Lista: {portadaElegida}</p>
            <div className="mt-4">
              <EntradaPortada
                onCambio={() => undefined}
                error="No pudimos subir la portada. Inténtalo de nuevo."
              />
            </div>
          </div>
        </Muestra>
      </div>
    </Seccion>
  );
}
