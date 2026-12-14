import type { ClasesAfectadas, SolicitudResumen, TipoTramiteCatalogo } from '@convoca/compartido';
import { UserMinus, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { AdjuntoDocumento } from '../../ui/AdjuntoDocumento';
import { AgendaClases } from '../../ui/AgendaClases';
import { AvisoObservacion } from '../../ui/AvisoObservacion';
import { BarraAccion } from '../../ui/BarraAccion';
import { Boton } from '../../ui/Boton';
import { EstadoGuardado } from '../../ui/EstadoGuardado';
import { FilaPersona } from '../../ui/FilaPersona';
import { FilaTramite } from '../../ui/FilaTramite';
import { Panel } from '../../ui/Panel';
import { SelectorBuscable, type OpcionBuscable } from '../../ui/SelectorBuscable';
import { TarjetaTipoTramite } from '../../ui/TarjetaTipoTramite';
import { desdeAhora, tutor } from './datos';

// Al cargar la galeria: «Guardado hace 5 s» sigue contando desde ahi.
const HACE_5S = Date.now() - 5000;
const HACE_1MIN = Date.now() - 60_000;
import { Muestra, Rejilla, Rotulo, Seccion } from './piezas';

const TIPO: TipoTramiteCatalogo = {
  codigo: 'HACKATON',
  nombre: 'Permiso para participar en hackatón o concurso',
  descripcion: 'Para faltar a clases mientras compites con tu equipo.',
  esquemaCampos: [
    { clave: 'equipo', etiqueta: 'Nombre del equipo', tipo: 'texto', obligatorio: true },
    {
      clave: 'constancia',
      etiqueta: 'Constancia de inscripción en el evento',
      tipo: 'archivo',
      obligatorio: true,
    },
  ],
  requiereEvento: true,
  pideFechas: true,
  esGrupal: true,
  permiteMonto: false,
  generaConstancia: true,
  tiposEvento: ['HACKATON', 'CONCURSO'],
  pasos: [
    { orden: 1, rolAprobador: 'TUTOR', obligatorio: true, diasLimite: 3 },
    { orden: 2, rolAprobador: 'DIRECTOR', obligatorio: true, diasLimite: 5 },
  ],
  medianaHoras: 62,
};

const TIPO_SIN_DATOS: TipoTramiteCatalogo = {
  ...TIPO,
  codigo: 'PRACTICAS',
  nombre: 'Prácticas pre-profesionales',
  descripcion: 'Para registrar tus prácticas y que la escuela las reconozca.',
  esquemaCampos: [],
  requiereEvento: false,
  esGrupal: false,
  tiposEvento: [],
  pasos: [{ orden: 1, rolAprobador: 'DIRECTOR', obligatorio: true, diasLimite: 5 }],
  medianaHoras: null,
};

const resumen = (
  cambios: Partial<SolicitudResumen> & Pick<SolicitudResumen, 'id' | 'estado'>,
): SolicitudResumen => ({
  codigo: `HACKATON-2026-00001${cambios.id}`,
  pasoActual: 1,
  pasoRol: 'TUTOR',
  tipo: { codigo: 'HACKATON', nombre: 'Permiso para hackatón' },
  evento: { id: 1, titulo: 'Hackatón Andina de Innovación Minera' },
  montoSolicitado: null,
  creadaEn: desdeAhora(-3 * 86_400_000),
  actualizadaEn: desdeAhora(-2 * 3_600_000),
  miRol: 'SOLICITANTE',
  pasos: [
    { orden: 1, rol: 'TUTOR', estado: 'actual' },
    { orden: 2, rol: 'DIRECTOR', estado: 'pendiente' },
  ],
  ...cambios,
});

const algoritmos = { id: 7, codigo: 'IS-401', nombre: 'Algoritmos y estructuras de datos' };
const redes = { id: 8, codigo: 'IS-503', nombre: 'Redes de computadoras' };
const docente = { id: 9, nombres: 'Marco', apellidos: 'Salazar Pinto' };
const CLASES: ClasesAfectadas = {
  origen: 'SOLICITUD',
  desde: '2026-12-14T05:00:00Z',
  hasta: '2026-12-16T05:00:00Z',
  participantes: [
    {
      usuario: { id: 1, nombres: 'Ana', apellidos: 'Rivas Soto' },
      clases: [
        { curso: algoritmos, docente, fecha: '2026-12-14', horaInicio: '08:00', horaFin: '10:00' },
        {
          curso: redes,
          docente: tutor,
          fecha: '2026-12-15',
          horaInicio: '14:00',
          horaFin: '16:00',
        },
      ],
    },
    {
      usuario: { id: 2, nombres: 'Luis', apellidos: 'Poma Yali' },
      clases: [
        { curso: algoritmos, docente, fecha: '2026-12-14', horaInicio: '08:00', horaFin: '10:00' },
      ],
    },
  ],
  sinCuenta: 1,
  sinHorario: 0,
  total: { clases: 3, cursos: 2 },
};

const EVENTOS_BUSCADOS: OpcionBuscable[] = [
  { id: 1, titulo: 'Hackatón Andina de Innovación Minera', detalle: '14 – 16 dic · Huancayo' },
  { id: 2, titulo: 'Concurso Nacional de Programación', detalle: '20 ene · Virtual' },
];

function SelectorDeMuestra({ inicial }: { inicial: OpcionBuscable | null }) {
  const [valor, setValor] = useState(inicial);
  const [busqueda, setBusqueda] = useState('');
  return (
    <SelectorBuscable
      id={`muestra-evento-${inicial?.id ?? 0}`}
      valor={valor}
      busqueda={busqueda}
      opciones={EVENTOS_BUSCADOS.filter((e) =>
        e.titulo.toLowerCase().includes(busqueda.toLowerCase()),
      )}
      placeholder="Nombre del evento u organizador"
      permiteNinguno
      onBuscar={setBusqueda}
      onElegir={setValor}
    />
  );
}

/** Las piezas del tramite por pasos (rediseno 3): elegir, llenar, revisar y seguir. */
export function Tramites() {
  return (
    <Seccion
      id="tramites"
      titulo="Trámites"
      bajada="Pedir un permiso tiene que sentirse más fácil que ir a la oficina, y seguirlo tiene que dar tranquilidad."
    >
      <Rejilla>
        <Muestra
          nombre="TarjetaTipoTramite"
          nota="Para qué sirve, qué documentos pide, quién firma y cuánto suele tardar (mediana real; sin datos, no se dice)."
        >
          <TarjetaTipoTramite tipo={TIPO} onElegir={() => undefined} />
          <Rotulo>Sin aprobados todavía</Rotulo>
          <TarjetaTipoTramite tipo={TIPO_SIN_DATOS} onElegir={() => undefined} />
        </Muestra>

        <Muestra
          nombre="EstadoGuardado"
          nota="El guardado automático a la vista. Sin conexión lo dice y reintenta."
        >
          <div className="flex flex-col gap-2 rounded-tarjeta border border-borde bg-superficie p-4">
            <EstadoGuardado fase="listo" guardadoEn={null} />
            <EstadoGuardado fase="guardando" guardadoEn={null} />
            <EstadoGuardado fase="guardado" guardadoEn={HACE_5S} />
            <EstadoGuardado fase="sin-conexion" guardadoEn={HACE_1MIN} />
          </div>
        </Muestra>

        <Muestra
          ancha
          nombre="BarraAccion"
          nota="La acción principal. En el celular, fija abajo sobre la navegación; aquí, en su lugar."
        >
          <div className="rounded-tarjeta border border-borde bg-superficie p-4">
            <BarraAccion
              fija={false}
              detalle={<EstadoGuardado fase="guardado" guardadoEn={HACE_5S} />}
            >
              <Boton variante="secundario">Atrás</Boton>
              <Boton variante="principal">Siguiente</Boton>
            </BarraAccion>
          </div>
        </Muestra>

        <Muestra
          nombre="AdjuntoDocumento"
          nota="Soltar o tocar para elegir; vista previa, avance de la subida y el rechazo de la API."
        >
          <Rotulo>Vacío</Rotulo>
          <AdjuntoDocumento id="muestra-adjunto-1" nombre={null} onElegir={() => undefined} />
          <Rotulo>Subiendo</Rotulo>
          <AdjuntoDocumento
            id="muestra-adjunto-2"
            nombre="constancia-equipo.pdf"
            tamanoBytes={482_000}
            progreso={0.62}
            onElegir={() => undefined}
          />
          <Rotulo>Con vista previa (imagen)</Rotulo>
          <AdjuntoDocumento
            id="muestra-adjunto-3"
            nombre="voucher.png"
            tamanoBytes={1_350_000}
            vistaPrevia={{ url: '/og-convoca.png', tipo: 'imagen' }}
            onElegir={() => undefined}
            onQuitar={() => undefined}
          />
          <Rotulo>Rechazado</Rotulo>
          <AdjuntoDocumento
            id="muestra-adjunto-4"
            nombre={null}
            invalido
            onElegir={() => undefined}
          />
          <p className="text-[13px] text-rechazado">
            El archivo no es un PDF ni una imagen: revisa que no esté dañado.
          </p>
        </Muestra>

        <Muestra
          nombre="SelectorBuscable"
          nota="Busca en todos los eventos, no solo en la primera página. Escribe «hack»."
        >
          <Rotulo>Sin elegir</Rotulo>
          <SelectorDeMuestra inicial={null} />
          <Rotulo>Elegido</Rotulo>
          <SelectorDeMuestra inicial={EVENTOS_BUSCADOS[0] ?? null} />
        </Muestra>

        <Muestra
          nombre="FilaPersona"
          nota="Participantes y resultados del padrón. Quien no tiene cuenta lo dice con icono y texto."
        >
          <ul className="flex flex-col divide-y divide-borde rounded-control border border-borde bg-superficie">
            <li>
              <FilaPersona
                persona={{ nombres: 'Ana', apellidos: 'Rivas Soto' }}
                detalle="Quien la pide · 2021100123"
              />
            </li>
            <li>
              <FilaPersona
                persona={{ nombres: 'Luis', apellidos: 'Poma Yali' }}
                detalle="Integrante · 2022100456"
                accion={<Boton variante="fantasma" icono={UserMinus} aria-label="Quitar" />}
              />
            </li>
            <li>
              <FilaPersona
                persona={{ nombres: 'Carmen', apellidos: 'Huamán Rojas' }}
                detalle="Ingresó en 2024"
                sinCuenta
                accion={<Boton icono={UserPlus}>Agregar</Boton>}
              />
            </li>
          </ul>
        </Muestra>

        <Muestra
          ancha
          nombre="AvisoObservacion"
          nota="Lo único que depende del estudiante, arriba y bien visible. «Corregir» abre el paso que corresponde."
        >
          <AvisoObservacion
            quien="Rosa Quispe Huamán"
            rol="Tutor"
            comentario="Indiquen el reto en el que compiten."
            cuando="2026-12-01T15:10:00Z"
            paso="Datos"
            onCorregir={() => undefined}
          />
        </Muestra>

        <Muestra
          ancha
          nombre="FilaTramite"
          nota="Mis trámites: EstadoChip, en qué paso va y la cadena en miniatura. La OBSERVADA va resaltada."
        >
          <div className="flex flex-col gap-3">
            <FilaTramite
              resaltada
              solicitud={resumen({
                id: 1,
                estado: 'OBSERVADA',
                pasos: [
                  { orden: 1, rol: 'TUTOR', estado: 'observado' },
                  { orden: 2, rol: 'DIRECTOR', estado: 'pendiente' },
                ],
              })}
              enQueVa="Tiene observaciones: corrígela y reenvíala"
            />
            <FilaTramite
              solicitud={resumen({ id: 2, estado: 'EN_REVISION' })}
              enQueVa="La revisa Tutor · paso 1 de 2"
            />
            <FilaTramite
              solicitud={resumen({
                id: 3,
                estado: 'APROBADA',
                pasoActual: null,
                pasos: [
                  { orden: 1, rol: 'TUTOR', estado: 'firmado' },
                  { orden: 2, rol: 'DIRECTOR', estado: 'firmado' },
                ],
              })}
              enQueVa="Aprobada por toda la cadena"
            />
          </div>
        </Muestra>

        <Muestra
          ancha
          nombre="AgendaClases"
          nota="Las clases que se pierden, por día: hora, curso y docente; si van varios, quién la pierde."
        >
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <Panel titulo="Clases que se pierden">
              <AgendaClases datos={CLASES} />
            </Panel>
            <Panel titulo="Sin clases en esas fechas">
              <AgendaClases
                datos={{
                  ...CLASES,
                  participantes: [],
                  sinCuenta: 0,
                  sinHorario: 0,
                  total: { clases: 0, cursos: 0 },
                }}
              />
              <AgendaClases
                datos={{
                  ...CLASES,
                  participantes: CLASES.participantes.slice(0, 1),
                  sinCuenta: 0,
                  sinHorario: 1,
                  total: { clases: 0, cursos: 0 },
                }}
              />
            </Panel>
          </div>
        </Muestra>
      </Rejilla>
    </Seccion>
  );
}
