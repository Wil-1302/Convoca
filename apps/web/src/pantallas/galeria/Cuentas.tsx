import {
  MENSAJE_FUERA_DEL_PADRON,
  SUGERENCIAS_TECNOLOGIAS,
  clasificarFilas,
  contarClases,
  type EstudiantePadron,
  type FilaPadron,
  type UsuarioAdmin,
} from '@convoca/compartido';
import { MessageSquare } from 'lucide-react';
import { useState } from 'react';
import { ErrorApi } from '../../api/cliente';
import { Boton } from '../../ui/Boton';
import { Campo } from '../../ui/Campos';
import { ChipClaseFila, ChipPadron, ChipRol } from '../../ui/ChipsCuenta';
import { ContadoresAnio } from '../../ui/ContadoresAnio';
import { Dialogo } from '../../ui/Dialogo';
import { EntradaClave } from '../../ui/EntradaClave';
import { EntradaCodigo } from '../../ui/EntradaCodigo';
import { EntradaEtiquetas } from '../../ui/EntradaEtiquetas';
import { Pasos } from '../../ui/Pasos';
import { SoltarArchivos } from '../../ui/SoltarArchivos';
import { PasoCodigo, PasoCorreo, PasoCuenta, PasoNuevaClave } from '../cuentas/PasosCuenta';
import {
  ElegirTipo,
  FilaEstudiante,
  FormularioEstudiante,
  VistaPrevia,
} from '../padron/PiezasPadron';
import { FormularioMiContrasena } from '../cuentas/MiContrasena';
import {
  ContrasenaAsignada,
  FilaPendiente,
  FilaUsuario,
  FormularioPersonal,
  FormularioRestablecer,
} from '../usuarios/PiezasUsuarios';
import { CuentaPendiente, RecuperarSinCorreo } from '../cuentas/CuentaPendiente';
import {
  EstadoCorreo,
  FormularioContacto,
  FormularioCorreo,
  PruebaCorreo,
  QueCambiaConCorreo,
} from '../correo/PiezasCorreo';
import type { ConfiguracionCorreo, CuentaPendiente as Pendiente } from '@convoca/compartido';

const SIN_CORREO: ConfiguracionCorreo = {
  host: null,
  puerto: null,
  seguro: false,
  usuario: null,
  remitente: null,
  tieneContrasena: false,
  probadoEn: null,
  activo: false,
  contactoAgregador: null,
};
const CON_CORREO: ConfiguracionCorreo = {
  host: 'smtp.gmail.com',
  puerto: 587,
  seguro: false,
  usuario: 'convoca.efpisc@gmail.com',
  remitente: 'Convoca EFPISC <convoca.efpisc@gmail.com>',
  tieneContrasena: true,
  probadoEn: '2026-12-14T15:30:00.000Z',
  activo: true,
  contactoAgregador: 'eventos@undac.edu.pe',
};
const PENDIENTES: Pendiente[] = [
  {
    id: 41,
    nombres: 'Luz Marina',
    apellidos: 'Huamán Rojas',
    email: 'lhuamanr@undac.edu.pe',
    tipo: 'ESTUDIANTE',
    anioIngreso: 2024,
    ciclo: 5,
    pedidaEn: '2026-12-14T14:10:00.000Z',
  },
  {
    id: 42,
    nombres: 'Bruno',
    apellidos: 'Salazar Inga',
    email: 'bsalazari@undac.edu.pe',
    tipo: 'DOCENTE',
    anioIngreso: null,
    ciclo: null,
    pedidaEn: '2026-12-14T16:45:00.000Z',
  },
];
import { Muestra, Rejilla, Rotulo, Seccion } from './piezas';

// Todo inventado. Las acciones no llaman a la API: esperan un momento y no hacen nada (o
// fallan con el error real que mostraria la pantalla).

const espera = () =>
  new Promise<void>((listo) => {
    setTimeout(listo, 600);
  });
const fueraDelPadron = async () => {
  await espera();
  throw new ErrorApi(404, 'FUERA_DEL_PADRON', MENSAJE_FUERA_DEL_PADRON);
};
const nada = () => undefined;

const enviado = (segundos: number) => ({
  venceEn: new Date(Date.now() + 15 * 60_000).toISOString(),
  reenviarDesde: new Date(Date.now() + segundos * 1000).toISOString(),
});

const ESTUDIANTES: EstudiantePadron[] = [
  {
    id: 1,
    tipo: 'ESTUDIANTE',
    apellidoPaterno: 'De la Cruz',
    apellidoMaterno: 'Soto',
    nombres: 'Lucía Elena',
    correo: 'ldelacruzs@undac.edu.pe',
    anioIngreso: 2023,
    estado: 'PENDIENTE',
  },
  {
    id: 2,
    tipo: 'ESTUDIANTE',
    apellidoPaterno: 'Quispe',
    apellidoMaterno: 'Mamani',
    nombres: 'Rosa',
    correo: 'rquispem@undac.edu.pe',
    anioIngreso: 2022,
    estado: 'REGISTRADO',
  },
  {
    id: 3,
    tipo: 'ESTUDIANTE',
    apellidoPaterno: 'Vega',
    apellidoMaterno: 'Ríos',
    nombres: 'Pedro',
    correo: 'pvegar@undac.edu.pe',
    anioIngreso: 2020,
    estado: 'RETIRADO',
  },
  {
    id: 4,
    tipo: 'DOCENTE',
    apellidoPaterno: 'Salazar',
    apellidoMaterno: 'Inga',
    nombres: 'Bruno',
    correo: 'bsalazari@undac.edu.pe',
    anioIngreso: null,
    estado: 'PENDIENTE',
  },
];

const fila = (origen: string, datos: Partial<FilaPadron>): FilaPadron => ({
  origen,
  tipo: 'ESTUDIANTE',
  apellidoPaterno: 'Huamán',
  apellidoMaterno: 'Torres',
  nombres: 'Iván',
  correo: null,
  anioIngreso: 2024,
  ...datos,
});

const LEIDAS: FilaPadron[] = [
  fila('Merito-99Z.pdf · fila 1', {}),
  fila('Merito-99Z.pdf · fila 2', { apellidoPaterno: 'Del Valle', nombres: 'Sara' }),
  fila('Merito-99Z.pdf · fila 3', { apellidoMaterno: 'Tello', nombres: 'Irma' }),
  fila('extra.csv · fila 2', { apellidoPaterno: 'Rojas', nombres: 'Ana', correo: 'ana@gmail.com' }),
  fila('extra.csv · fila 3', { apellidoPaterno: 'Paucar', nombres: '', anioIngreso: 2021 }),
  fila('extra.csv · fila 4', {
    apellidoPaterno: 'Quispe',
    apellidoMaterno: 'Mamani',
    nombres: 'Rosa',
    anioIngreso: 2022,
  }),
];
const PADRON_FICTICIO = new Map([
  [
    'rquispem@undac.edu.pe',
    { apellidoPaterno: 'Quispe', apellidoMaterno: 'Mamani', nombres: 'Rosa' },
  ],
]);

const USUARIOS: UsuarioAdmin[] = [
  {
    id: 10,
    nombres: 'Elsa',
    apellidos: 'Rojas Paredes',
    email: 'erojas@undac.edu.pe',
    activo: true,
    roles: ['DOCENTE', 'TUTOR'],
    enPadron: false,
  },
  {
    id: 11,
    nombres: 'Raúl',
    apellidos: 'Medina Cóndor',
    email: 'admin@convoca.test',
    activo: true,
    roles: ['ADMIN'],
    enPadron: false,
  },
  {
    id: 12,
    nombres: 'Rosa',
    apellidos: 'Quispe Mamani',
    email: 'rquispem@undac.edu.pe',
    activo: true,
    roles: ['ESTUDIANTE', 'PROMOTOR'],
    enPadron: true,
  },
  {
    id: 13,
    nombres: 'Jorge',
    apellidos: 'Salas Ñaupari',
    email: 'jsalas@undac.edu.pe',
    activo: false,
    roles: ['SECRETARIA'],
    enPadron: false,
  },
];

function VistaPreviaDeMuestra() {
  const [leidas, setLeidas] = useState(LEIDAS);
  const [descartadas, setDescartadas] = useState<Set<number>>(new Set());
  const filas = clasificarFilas(leidas, PADRON_FICTICIO, 2026);
  return (
    <VistaPrevia
      filas={filas}
      cuenta={contarClases(filas)}
      descartadas={descartadas}
      onDescartar={(i, si) => {
        const otras = new Set(descartadas);
        if (si) otras.add(i);
        else otras.delete(i);
        setDescartadas(otras);
      }}
      onCorregir={(i, corregida) => {
        setLeidas(leidas.map((f, j) => (j === i ? corregida : f)));
      }}
    />
  );
}

function DialogoDeMuestra() {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Boton
        icono={MessageSquare}
        onClick={() => {
          setAbierto(true);
        }}
      >
        Abrir una ventana
      </Boton>
      <Dialogo
        abierto={abierto}
        titulo="Quitar del padrón"
        bajada="Capa 3: flota sobre el contenido, con desenfoque. Esc la cierra."
        onCerrar={() => {
          setAbierto(false);
        }}
      >
        <p className="text-texto-2">El foco queda adentro y el resto de la página, inerte.</p>
        <div className="flex justify-end gap-2">
          <Boton
            variante="fantasma"
            onClick={() => {
              setAbierto(false);
            }}
          >
            Cancelar
          </Boton>
          <Boton
            variante="rechazar"
            onClick={() => {
              setAbierto(false);
            }}
          >
            Quitar
          </Boton>
        </div>
      </Dialogo>
    </>
  );
}

function EtiquetasDeMuestra() {
  const [valor, setValor] = useState(['Python', 'Arduino']);
  return (
    <EntradaEtiquetas
      etiqueta="Tecnologías"
      valor={valor}
      onCambiar={setValor}
      sugerencias={SUGERENCIAS_TECNOLOGIAS}
    />
  );
}

/** Registro, recuperacion, padron y administracion de cuentas. */
export function Cuentas() {
  return (
    <Seccion
      id="cuentas"
      titulo="Cuentas y padrón"
      bajada="Crear cuenta con el correo institucional, recuperar la contraseña, el padrón de estudiantes con su importación y la administración de cuentas. Las pantallas: /registro, /recuperar, /admin/padron y /admin/usuarios."
    >
      <Rejilla>
        <Muestra nombre="ChipPadron" nota="Estado de un estudiante en el padrón.">
          <div className="flex flex-wrap gap-2">
            <ChipPadron estado="PENDIENTE" />
            <ChipPadron estado="REGISTRADO" />
            <ChipPadron estado="RETIRADO" />
          </div>
        </Muestra>
        <Muestra nombre="ChipClaseFila" nota="Cómo quedó cada fila en la vista previa.">
          <div className="flex flex-wrap gap-2">
            <ChipClaseFila clase="NUEVA" />
            <ChipClaseFila clase="EXISTENTE" />
            <ChipClaseFila clase="CORREO_REPETIDO" />
            <ChipClaseFila clase="OTRO_DOMINIO" />
            <ChipClaseFila clase="INCOMPLETA" />
          </div>
        </Muestra>
        <Muestra nombre="ChipRol" nota="Un rol vigente; con su botón para quitarlo o sin él.">
          <div className="flex flex-wrap gap-2">
            <ChipRol rol="DOCENTE" onQuitar={nada} />
            <ChipRol rol="ADMIN" />
            <ChipRol rol="ESTUDIANTE" />
          </div>
        </Muestra>
        <Muestra nombre="Pasos" nota="En qué paso va un flujo corto. El actual, en cian.">
          <div className="flex flex-col gap-4">
            <Pasos pasos={['Tu correo', 'El código', 'Tu cuenta']} actual={0} />
            <Pasos pasos={['Tu correo', 'El código', 'Tu cuenta']} actual={2} />
          </div>
        </Muestra>
        <Muestra nombre="EntradaCodigo" nota="Teclado numérico y autocompletado del código.">
          <div className="flex flex-col gap-3">
            <EntradaCodigo aria-label="Código de muestra" />
            <Campo etiqueta="Con error" obligatorio error="El código tiene 6 dígitos">
              {({ id, describedBy, invalido }) => (
                <EntradaCodigo
                  id={id}
                  aria-describedby={describedBy}
                  invalido={invalido}
                  defaultValue="1234"
                />
              )}
            </Campo>
          </div>
        </Muestra>
        <Muestra nombre="EntradaClave" nota="Con el botón para ver lo que se escribe.">
          <EntradaClave aria-label="Contraseña de muestra" defaultValue="una-frase-larga" />
        </Muestra>
        <Muestra nombre="EntradaEtiquetas" nota="Sugerencias de un toque y las propias.">
          <EtiquetasDeMuestra />
        </Muestra>
        <Muestra nombre="SoltarArchivos" nota="Varios archivos a la vez; leyendo.">
          <div className="flex flex-col gap-3">
            <SoltarArchivos
              titulo="Elige o suelta los archivos"
              ayuda="PDF de e-UNDAC, Excel o CSV."
              aceptar=".pdf,.xlsx,.csv"
              onElegir={nada}
            />
            <SoltarArchivos
              titulo=""
              ayuda="PDF de e-UNDAC, Excel o CSV."
              aceptar=".pdf"
              ocupado
              onElegir={nada}
            />
          </div>
        </Muestra>
        <Muestra
          nombre="ContadoresAnio"
          nota="Por año de ingreso; el elegido filtra la lista."
          ancha
        >
          <ContadoresAnio
            porAnio={[
              { anio: 2026, pendientes: 31, registrados: 4, retirados: 0 },
              { anio: 2025, pendientes: 20, registrados: 18, retirados: 0 },
              { anio: 2024, pendientes: 9, registrados: 25, retirados: 1 },
              { anio: 2023, pendientes: 6, registrados: 26, retirados: 2 },
            ]}
            elegido={2025}
            onElegir={nada}
          />
        </Muestra>
        <Muestra nombre="Dialogo" nota="Ventana modal: confirmar, agregar, importar.">
          <DialogoDeMuestra />
        </Muestra>
      </Rejilla>

      <Rejilla>
        <Muestra nombre="PasoCorreo" nota="Fuera del padrón: el mensaje exacto de la escuela.">
          <div className="rounded-tarjeta border border-borde-fuerte bg-elevada p-4">
            <PasoCorreo
              ayuda="El de la UNDAC: inicial de tu nombre, tu apellido paterno y la inicial del materno."
              boton="Enviarme un código"
              onEnviar={fueraDelPadron}
            />
          </div>
        </Muestra>
        <Muestra nombre="PasoCodigo" nota="Reenvío con espera de un minuto.">
          <div className="rounded-tarjeta border border-borde-fuerte bg-elevada p-4">
            <PasoCodigo
              correo="ldelacruzs@undac.edu.pe"
              enviado={enviado(45)}
              onVerificar={espera}
              onReenviar={espera}
              onCambiarCorreo={nada}
            />
          </div>
        </Muestra>
        <Muestra nombre="PasoCuenta" nota="El nombre viene del padrón y no se edita." ancha>
          <div className="max-w-xl rounded-tarjeta border border-borde-fuerte bg-elevada p-4">
            <PasoCuenta
              datos={{
                nombres: 'Lucía Elena',
                apellidos: 'De la Cruz Soto',
                correo: 'ldelacruzs@undac.edu.pe',
                tipo: 'ESTUDIANTE',
                anioIngreso: 2023,
              }}
              onCrear={espera}
            />
          </div>
        </Muestra>
        <Muestra nombre="PasoCuenta (docente)" nota="Sin semestre: solo celular e intereses." ancha>
          <div className="max-w-xl rounded-tarjeta border border-borde-fuerte bg-elevada p-4">
            <PasoCuenta
              datos={{
                nombres: 'Bruno',
                apellidos: 'Salazar Inga',
                correo: 'bsalazari@undac.edu.pe',
                tipo: 'DOCENTE',
                anioIngreso: null,
              }}
              onCrear={espera}
            />
          </div>
        </Muestra>
        <Muestra
          nombre="PasoCuenta (sin correo)"
          nota="Sin código: no muestra el nombre y la cuenta queda pendiente."
          ancha
        >
          <div className="max-w-xl rounded-tarjeta border border-borde-fuerte bg-elevada p-4">
            <PasoCuenta
              datos={{ correo: 'lhuamanr@undac.edu.pe', tipo: 'ESTUDIANTE' }}
              onCrear={espera}
            />
          </div>
        </Muestra>
        <Muestra nombre="CuentaPendiente" nota="Al pedir la cuenta sin correo configurado.">
          <div className="rounded-tarjeta border border-borde-fuerte bg-elevada p-4">
            <CuentaPendiente correo="lhuamanr@undac.edu.pe" />
          </div>
        </Muestra>
        <Muestra nombre="RecuperarSinCorreo" nota="«Olvidé mi contraseña» sin correo configurado.">
          <div className="rounded-tarjeta border border-borde-fuerte bg-elevada p-4">
            <RecuperarSinCorreo />
          </div>
        </Muestra>
        <Muestra nombre="PasoNuevaClave" nota="Olvidé mi contraseña: código y contraseña nueva.">
          <div className="rounded-tarjeta border border-borde-fuerte bg-elevada p-4">
            <PasoNuevaClave
              correo="tutor@convoca.test"
              enviado={enviado(0)}
              onCambiar={espera}
              onReenviar={espera}
              onCambiarCorreo={nada}
            />
          </div>
        </Muestra>
        <Muestra
          nombre="PasoCorreo + «Ya tengo un código»"
          nota="En /recuperar: quien ya tiene un código sigue con él."
        >
          <div className="rounded-tarjeta border border-borde-fuerte bg-elevada p-4">
            <PasoCorreo
              ayuda="El correo con el que entras a Convoca."
              boton="Enviarme un código"
              onEnviar={espera}
              onTengoCodigo={nada}
            />
          </div>
        </Muestra>
        <Muestra
          nombre="PasoNuevaClave sin envío"
          nota="El código llegó antes: se puede pedir otro al momento."
        >
          <div className="rounded-tarjeta border border-borde-fuerte bg-elevada p-4">
            <PasoNuevaClave
              correo="nueva.docente@convoca.test"
              enviado={null}
              onCambiar={espera}
              onReenviar={espera}
              onCambiarCorreo={nada}
            />
          </div>
        </Muestra>
        <Muestra nombre="ElegirTipo" nota="Filtra el padrón o dice qué se importa o agrega.">
          <div className="flex flex-col gap-3">
            <ElegirTipo
              etiqueta="De quiénes"
              conTodos
              valor={undefined}
              cuenta={{ ESTUDIANTE: 220, DOCENTE: 17 }}
              onElegir={nada}
            />
            <ElegirTipo etiqueta="Qué vas a importar" valor="DOCENTE" onElegir={nada} />
            <ElegirTipo etiqueta="Ya elegido" valor="ESTUDIANTE" desactivado onElegir={nada} />
          </div>
        </Muestra>
        <Muestra nombre="FormularioEstudiante" nota="Agregar a mano; el correo sale de la regla.">
          <div className="rounded-tarjeta border border-borde-fuerte bg-elevada p-4">
            <FormularioEstudiante onGuardar={espera} onCancelar={nada} />
          </div>
        </Muestra>
        <Muestra
          nombre="FilaEstudiante"
          nota="Para ADMIN (elegir, editar, quitar) y para DIRECTOR (solo ver)."
          ancha
        >
          <Rotulo>Administración</Rotulo>
          <ul className="flex flex-col gap-2">
            {ESTUDIANTES.map((e, i) => (
              <FilaEstudiante
                key={e.id}
                estudiante={e}
                elegido={i === 0}
                onElegir={nada}
                onEditar={nada}
                onQuitar={nada}
                onReincorporar={nada}
              />
            ))}
          </ul>
          <Rotulo>Dirección</Rotulo>
          <ul className="flex flex-col gap-2">
            {ESTUDIANTES.slice(0, 2).map((e) => (
              <FilaEstudiante key={e.id} estudiante={e} />
            ))}
          </ul>
        </Muestra>
        <Muestra
          nombre="VistaPrevia"
          nota="Cada fila clasificada con su motivo; se corrige o se descarta antes de importar. Usa el clasificador real."
          ancha
        >
          <VistaPreviaDeMuestra />
        </Muestra>
        <Muestra
          nombre="FilaUsuario"
          nota="Roles, agregar uno, activar o desactivar; la tuya no se desactiva."
          ancha
        >
          <ul className="flex flex-col gap-2">
            {USUARIOS.map((u) => (
              <FilaUsuario key={u.id} usuario={u} esYo={u.id === 11} onCambio={nada} />
            ))}
          </ul>
        </Muestra>
        <Muestra
          nombre="FilaPendiente"
          nota="Cuentas pedidas sin correo: aprobar o rechazar (se confirma)."
          ancha
        >
          <ul className="flex flex-col gap-2">
            {PENDIENTES.map((c) => (
              <FilaPendiente key={c.id} cuenta={c} onDecidir={nada} />
            ))}
          </ul>
        </Muestra>
        <Muestra
          nombre="ContrasenaAsignada"
          nota="Una sola vez, al crear la cuenta o al restablecerla: el admin la copia y la da en persona."
        >
          <div className="flex flex-col gap-2">
            <ContrasenaAsignada
              email="nueva.secretaria@undac.edu.pe"
              password="Kp7mWq2xRt9vNs"
              onListo={nada}
            />
            <ContrasenaAsignada
              email="tutor@undac.edu.pe"
              password="Hr4vZt8mQx2pLw"
              restablecida
              onListo={nada}
            />
          </div>
        </Muestra>
        <Muestra nombre="FormularioRestablecer" nota="Contraseña temporal, escrita o generada.">
          <div className="rounded-tarjeta border border-borde-fuerte bg-elevada p-4">
            <FormularioRestablecer
              email="tutor@undac.edu.pe"
              onRestablecer={espera}
              onCancelar={nada}
            />
          </div>
        </Muestra>
        <Muestra
          nombre="EstadoCorreo · QueCambiaConCorreo"
          nota="/admin/correo: sin configurar, sin probar o activo, y qué cambia."
        >
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <EstadoCorreo configuracion={SIN_CORREO} />
              <EstadoCorreo configuracion={{ ...CON_CORREO, activo: false, probadoEn: null }} />
              <EstadoCorreo configuracion={CON_CORREO} />
            </div>
            <QueCambiaConCorreo activo={false} />
            <QueCambiaConCorreo activo />
          </div>
        </Muestra>
        <Muestra
          nombre="FormularioCorreo"
          nota="La contraseña de aplicación guardada nunca vuelve: vacía, se conserva."
          ancha
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-tarjeta border border-borde-fuerte bg-elevada p-4">
              <FormularioCorreo configuracion={SIN_CORREO} onGuardar={espera} />
            </div>
            <div className="rounded-tarjeta border border-borde-fuerte bg-elevada p-4">
              <FormularioCorreo configuracion={CON_CORREO} onGuardar={espera} />
            </div>
          </div>
        </Muestra>
        <Muestra nombre="PruebaCorreo · FormularioContacto" nota="Correo de prueba y agregador.">
          <div className="flex flex-col gap-4 rounded-tarjeta border border-borde-fuerte bg-elevada p-4">
            <PruebaCorreo paraInicial="convoca.efpisc@gmail.com" onProbar={espera} />
            <FormularioContacto contacto="eventos@undac.edu.pe" onGuardar={espera} />
          </div>
        </Muestra>
        <Muestra
          nombre="FormularioMiContrasena"
          nota="Mi cuenta y el primer ingreso con una contraseña asignada."
        >
          <div className="rounded-tarjeta border border-borde-fuerte bg-elevada p-4">
            <FormularioMiContrasena onCambiar={espera} />
          </div>
        </Muestra>
        <Muestra
          nombre="FormularioPersonal"
          nota="Roles y contraseña asignada (escrita o generada)."
        >
          <div className="rounded-tarjeta border border-borde-fuerte bg-elevada p-4">
            <FormularioPersonal onCrear={espera} onCancelar={nada} />
          </div>
        </Muestra>
      </Rejilla>
    </Seccion>
  );
}
