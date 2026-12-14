import { CalendarDays, House, RotateCw } from 'lucide-react';
import { TarjetaSinConexion } from '../../layout/AvisoConexion';
import { TiraDemo } from '../../layout/FranjaDemo';
import { CerradoEnDemo } from '../cuentas/CerradoEnDemo';
import { PaginaError } from '../../layout/LimiteDeError';
import { Boton } from '../../ui/Boton';
import { Dibujo } from '../../ui/Ilustracion';
import { ILUSTRACIONES, type Ilustracion } from '../../ui/ilustraciones';
import { PaginaAviso } from '../../ui/PaginaAviso';
import { PantallaCargando } from '../../ui/PantallaCargando';
import { Muestra, Rejilla, Seccion } from './piezas';

/** Donde aparece cada dibujo. Un Record: un dibujo nuevo sin uso no compila. */
const USOS: Record<Ilustracion, string> = {
  cartelera: 'Cartelera sin eventos publicados',
  busqueda: 'Filtros o búsquedas sin resultados (cartelera, padrón, cuentas)',
  tramites: 'Mis trámites vacío',
  aldia: 'Bandeja al día: nada por firmar ni por verificar',
  avisos: 'Avisos: todo leído',
  padron: 'Padrón vacío',
  periodos: 'Sin periodos cargados',
  acceso: 'Pantalla de otro rol',
  cumbre: 'Ranking sin datos todavía',
  calendario: 'Periodo o mes sin eventos',
  inscripciones: 'Sin inscripciones abiertas',
  personas: 'Nadie tiene su semestre registrado',
  fluye: 'Ningún trámite atascado',
  sello: 'Contraseña cambiada',
  sendero: 'La 404',
  castillete: 'Error general',
  senal: 'Sin conexión',
};

/**
 * El juego de ilustraciones: una sola mano (trazo de 1,5, tinta con un acento cian) sobre el
 * mismo horizonte de cerros de Pasco. Cada estado vacio usa una; la 404 y los errores, las
 * suyas. Despues, las paginas que avisan y el esqueleto mientras llega una pantalla.
 */
export function Ilustraciones() {
  return (
    <Seccion
      id="ilustraciones"
      titulo="Ilustraciones y avisos"
      bajada="Un trazo, un acento, el horizonte de Cerro de Pasco detrás. Cada estado vacío, la 404 y los errores hablan con estos dibujos."
    >
      <Muestra ancha nombre="Dibujo" nota="Todo el juego, con dónde se usa cada uno.">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {ILUSTRACIONES.map((nombre) => (
            <li
              key={nombre}
              className="flex flex-col items-center gap-2 rounded-tarjeta border border-borde bg-superficie p-3 text-center"
            >
              <Dibujo nombre={nombre} className="h-20 w-24 text-texto-2" />
              <p className="font-cifra text-[12px] text-texto">{nombre}</p>
              <p className="text-[12px] text-texto-2">{USOS[nombre]}</p>
            </li>
          ))}
        </ul>
      </Muestra>

      <Rejilla>
        <Muestra nombre="PaginaAviso" nota="La 404 (NoEncontrada), dentro del marco.">
          <div className="rounded-tarjeta border border-borde">
            <PaginaAviso
              ilustracion="sendero"
              rotulo="404 · Sin camino"
              titulo="Por aquí no hay nada"
              acciones={
                <>
                  <Boton variante="principal" icono={House}>
                    Ir al inicio
                  </Boton>
                  <Boton icono={CalendarDays}>Ver la cartelera</Boton>
                </>
              }
            >
              Puede que el enlace esté mal escrito o que la página ya no exista.
            </PaginaAviso>
          </div>
        </Muestra>
        <Muestra
          nombre="PaginaError"
          nota="Lo que muestra LimiteDeError si una pantalla se rompe. Si su JS no llegó, habla de la señal."
        >
          <div className="flex flex-col gap-3">
            <div className="rounded-tarjeta border border-borde">
              <PaginaError error={new Error('Algo se rompió al dibujar')} />
            </div>
            <div className="rounded-tarjeta border border-borde">
              <PaginaError error={new TypeError('Failed to fetch dynamically imported module')} />
            </div>
          </div>
        </Muestra>
        <Muestra
          nombre="TarjetaSinConexion"
          nota="AvisoConexion la muestra abajo, flotando, mientras no hay señal. Lo que se guarda espera y sale solo al volver."
        >
          <div className="flex flex-col items-start gap-3">
            <TarjetaSinConexion enEspera={0} />
            <TarjetaSinConexion enEspera={1} />
            <TarjetaSinConexion enEspera={3} />
          </div>
        </Muestra>
        <Muestra
          nombre="TiraDemo"
          nota="FranjaDemo la pone arriba de todas las pantallas cuando la instalación es la demo (CONVOCA_DEMO=true)."
          ancha
        >
          <TiraDemo />
        </Muestra>
        <Muestra
          nombre="CerradoEnDemo"
          nota="En la demo, /registro y /recuperar muestran esto en lugar de los pasos: no sale ningún correo."
        >
          <CerradoEnDemo que="registro" />
          <CerradoEnDemo que="recuperacion" />
        </Muestra>
        <Muestra
          nombre="PantallaCargando"
          nota="Mientras llega el JS de una pantalla: esqueleto, nunca spinner."
          ancha
        >
          <div className="rounded-tarjeta border border-borde p-4">
            <PantallaCargando />
          </div>
          <p className="flex items-center gap-1.5 text-[13px] text-texto-2">
            <RotateCw aria-hidden className="size-3.5" />
            Con <code className="font-cifra">completa</code>, ocupa la ventana: el arranque, fuera
            del marco.
          </p>
        </Muestra>
      </Rejilla>
    </Seccion>
  );
}
