import {
  camposObservables,
  type AccionDecision,
  type SolicitudEnBandeja,
  type TipoTramitePublico,
} from '@convoca/compartido';
import { Check, MessageSquareWarning, X } from 'lucide-react';
import { useState } from 'react';
import { ContadorNav } from '../../layout/Navegacion';
import { AvisoObservacion } from '../../ui/AvisoObservacion';
import { Boton } from '../../ui/Boton';
import { Campo, EntradaTexto, MarcaPorCorregir } from '../../ui/Campos';
import { DialogoDecision } from '../../ui/DialogoDecision';
import { FilaBandeja } from '../../ui/FilaBandeja';
import { HistorialObservaciones } from '../../ui/HistorialObservaciones';
import { Semaforo } from '../../ui/mando/Semaforo';
import { MarcarCampos } from '../../ui/MarcarCampos';
import { ResumenSolicitud } from '../../ui/ResumenSolicitud';
import { Vacio } from '../../ui/Vacio';
import { AvisoSinPeriodo } from '../inicio/comunes';
import { tutor } from './datos';
import { Muestra, Rejilla, Rotulo, Seccion } from './piezas';

const DIA = 86_400_000;
const AHORA = new Date();
const haceDias = (dias: number) => new Date(AHORA.getTime() - dias * DIA - 3_600_000).toISOString();

const APOYO: TipoTramitePublico = {
  codigo: 'APOYO_ECONOMICO',
  nombre: 'Apoyo económico',
  descripcion: '-',
  esquemaCampos: [
    {
      clave: 'concepto',
      etiqueta: 'Concepto principal',
      tipo: 'seleccion',
      obligatorio: true,
      opciones: [{ valor: 'PASAJES', etiqueta: 'Pasajes' }],
    },
    { clave: 'justificacion', etiqueta: 'Justificación', tipo: 'texto', obligatorio: true },
    { clave: 'cotizacion', etiqueta: 'Cotización o proforma', tipo: 'archivo', obligatorio: true },
  ],
  requiereEvento: false,
  pideFechas: false,
  esGrupal: true,
  permiteMonto: true,
  generaConstancia: false,
  tiposEvento: ['HACKATON'],
  pasos: [
    { orden: 1, rolAprobador: 'DIRECTOR', obligatorio: true, diasLimite: 5 },
    { orden: 2, rolAprobador: 'DECANO', obligatorio: true, diasLimite: 7 },
  ],
};

const fila = (
  id: number,
  dias: number,
  cambios: Partial<SolicitudEnBandeja> = {},
): SolicitudEnBandeja => ({
  id,
  codigo: `HACKATON-2026-${String(id).padStart(6, '0')}`,
  estado: 'ENVIADA',
  pasoActual: 1,
  paso: { rolAprobador: 'TUTOR', obligatorio: true, diasLimite: 3 },
  esperaDesde: haceDias(dias),
  venceEn: null,
  tipo: { codigo: 'HACKATON', nombre: 'Permiso para hackatón' },
  solicitante: { id: 10, nombres: 'Ana Lucía', apellidos: 'Rojas Paucar' },
  evento: { id: 1, titulo: 'Hackathon Andino de Datos Abiertos' },
  participantes: 3,
  codigoAlumno: '2022100045',
  paraCuando: new Date(AHORA.getTime() + 9 * DIA).toISOString().slice(0, 10),
  montoSolicitado: null,
  ...cambios,
});

function DecisionDeMuestra() {
  const [accion, setAccion] = useState<AccionDecision | null>(null);
  const [hecho, setHecho] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Boton
          variante="aprobar"
          icono={Check}
          onClick={() => {
            setAccion('APROBAR');
          }}
        >
          Aprobar con monto
        </Boton>
        <Boton
          variante="observar"
          icono={MessageSquareWarning}
          onClick={() => {
            setAccion('OBSERVAR');
          }}
        >
          Observar
        </Boton>
        <Boton
          variante="rechazar"
          icono={X}
          onClick={() => {
            setAccion('RECHAZAR');
          }}
        >
          Rechazar
        </Boton>
      </div>
      {hecho && <p className="font-cifra text-[12px] text-texto-2">{hecho}</p>}
      <DialogoDecision
        accion={accion}
        campos={camposObservables(APOYO)}
        monto={{ solicitado: 800, tope: 700 }}
        onCerrar={() => {
          setAccion(null);
        }}
        onConfirmar={(d) => {
          setHecho(JSON.stringify(d));
          setAccion(null);
        }}
      />
    </div>
  );
}

function MarcarDeMuestra() {
  const [marcados, setMarcados] = useState<string[]>(['cotizacion']);
  return (
    <MarcarCampos campos={camposObservables(APOYO)} marcados={marcados} onCambiar={setMarcados} />
  );
}

/** Bandeja y verificacion (rediseño 4): lo que usa quien firma. */
export function Bandeja() {
  return (
    <Seccion
      id="bandeja"
      titulo="Bandeja"
      bajada="Para quien firma muchos trámites con poco tiempo: cuánto esperan, qué piden y qué marcar al observar."
    >
      <Rejilla>
        <Muestra
          nombre="FilaBandeja"
          nota="El semáforo con los días: verde hasta 2, ámbar de 3 a 5, rojo desde 6 (late)."
          ancha
        >
          <div className="flex flex-col gap-3">
            <FilaBandeja solicitud={fila(1, 7)} ahora={AHORA} />
            <FilaBandeja
              solicitud={fila(2, 4, {
                tipo: { codigo: 'APOYO_ECONOMICO', nombre: 'Apoyo económico' },
                montoSolicitado: '800.00',
                participantes: 1,
                paso: { rolAprobador: 'DIRECTOR', obligatorio: true, diasLimite: 5 },
              })}
              ahora={AHORA}
            />
            <FilaBandeja
              solicitud={fila(3, 0, {
                evento: null,
                paraCuando: null,
                participantes: 1,
                paso: { rolAprobador: 'SECRETARIA', obligatorio: false, diasLimite: 2 },
              })}
              ahora={AHORA}
            />
          </div>
        </Muestra>
        <Muestra nombre="Semaforo · con días" nota="Color y cifra; el texto dice que espera.">
          <div className="flex flex-wrap gap-4">
            <Semaforo luz="verde" dias={0} />
            <Semaforo luz="verde" dias={2} />
            <Semaforo luz="ambar" dias={4} />
            <Semaforo luz="rojo" dias={9} />
          </div>
        </Muestra>
        <Muestra nombre="ContadorNav" nota="En la bandeja: lo que tengo que firmar. Quieto.">
          <div className="flex items-center gap-4">
            <ContadorNav cuenta={3} />
            <ContadorNav cuenta={128} />
            <span className="text-[13px] text-texto-2">(con 0 no se muestra)</span>
            <ContadorNav cuenta={0} />
          </div>
        </Muestra>
        <Muestra nombre="ResumenSolicitud" nota="Quién, qué, para cuándo y cuántas clases." ancha>
          <div className="flex flex-col gap-3">
            <ResumenSolicitud
              quien="Ana Lucía Rojas Paucar"
              acompanantes={2}
              que="Apoyo económico"
              evento="Hackathon Andino de Datos Abiertos"
              cuando="14–16 dic 2026"
              clases={{ clases: 6, cursos: 3 }}
              monto="Pide S/ 800.00"
            />
            <Rotulo>Sin horario cargado</Rotulo>
            <ResumenSolicitud
              quien="Bruno Salazar Inga"
              que="Justificación de inasistencia"
              cuando="2 dic. 2026"
              clases={{ clases: 0, cursos: 0, sinHorario: 1 }}
            />
            <Rotulo>Calculando las clases</Rotulo>
            <ResumenSolicitud
              quien="Bruno Salazar Inga"
              que="Visita técnica"
              cuando={null}
              clases={undefined}
            />
          </div>
        </Muestra>
        <Muestra nombre="DialogoDecision" nota="La confirmación de A, O y R; pide lo que falta.">
          <DecisionDeMuestra />
        </Muestra>
        <Muestra nombre="MarcarCampos" nota="Al observar: los campos por paso del formulario.">
          <MarcarDeMuestra />
        </Muestra>
        <Muestra nombre="HistorialObservaciones" nota="Observaciones y reenvíos, en orden.">
          <div className="flex flex-col gap-4">
            <HistorialObservaciones
              entradas={[
                {
                  tipo: 'observacion',
                  cuando: haceDias(5),
                  quien: 'Rosa Quispe Huamán',
                  rol: 'Tutoría',
                  comentario: 'Adjunta la cotización firmada por la agencia.',
                  campos: ['Cotización o proforma'],
                },
                { tipo: 'reenvio', cuando: haceDias(3) },
              ]}
            />
            <Rotulo>Sin observaciones</Rotulo>
            <HistorialObservaciones entradas={[]} />
          </div>
        </Muestra>
        <Muestra nombre="Campo · observado · MarcaPorCorregir" nota="Lo que el estudiante corrige.">
          <Campo etiqueta="Justificación" obligatorio observado>
            {({ id, describedBy }) => (
              <EntradaTexto id={id} aria-describedby={describedBy} defaultValue="Pasajes a Lima" />
            )}
          </Campo>
          <div className="mt-3">
            <MarcaPorCorregir />
          </div>
        </Muestra>
        <Muestra nombre="AvisoObservacion · con campos" nota="Lo que marcó quien observó.">
          <AvisoObservacion
            quien={`${tutor.nombres} ${tutor.apellidos}`}
            rol="Tutoría"
            comentario="Adjunta la cotización firmada y ajusta la justificación."
            cuando={haceDias(1)}
            paso="Documentos"
            campos={['Justificación', 'Cotización o proforma']}
            onCorregir={() => undefined}
          />
        </Muestra>
        <Muestra nombre="Vacio · al día" nota="La bandeja vacía celebra.">
          <Vacio
            ilustracion="aldia"
            titulo="Estás al día"
            accion={<Boton variante="secundario">Volver al inicio</Boton>}
          >
            No hay nada esperando tu firma.
          </Vacio>
        </Muestra>
        <Muestra nombre="AvisoSinPeriodo" nota="Tableros sin un periodo cargado para hoy.">
          <div className="flex flex-col gap-3">
            <AvisoSinPeriodo puedeCargar />
            <AvisoSinPeriodo puedeCargar={false} />
          </div>
        </Muestra>
      </Rejilla>
    </Seccion>
  );
}
