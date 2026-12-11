import type { MiniPaso } from '@convoca/compartido';
import { Trophy } from 'lucide-react';
import { useState } from 'react';
import { cx } from '../../ui/cx';
import { Anillo } from '../../ui/mando/Anillo';
import { Aparece } from '../../ui/mando/Aparece';
import { BarraH } from '../../ui/mando/BarraH';
import { Barras } from '../../ui/mando/Barras';
import { Contador } from '../../ui/mando/Contador';
import { CuentaRegresiva } from '../../ui/mando/CuentaRegresiva';
import { CifraMenor, DatoPrincipal } from '../../ui/mando/DatoPrincipal';
import { EnVivo, PuntoVivo } from '../../ui/mando/EnVivo';
import { LineaTemporal } from '../../ui/mando/LineaTemporal';
import { MiniLinea } from '../../ui/mando/MiniLinea';
import { Etiqueta, Pieza } from '../../ui/mando/Pieza';
import { PiezaRanking } from '../../ui/mando/Ranking';
import { Semaforo } from '../../ui/mando/Semaforo';
import { cifra, enSoles } from '../../utils/formato';
import { TableroComunidad } from '../inicio/Comunidad';
import {
  EsqueletoTablero,
  ErrorTablero,
  PiezaCierres,
  Rejilla as RejillaTablero,
} from '../inicio/comunes';
import { TableroDireccion } from '../inicio/Direccion';
import { TableroEstudiante } from '../inicio/Estudiante';
import { TableroFirmante } from '../inicio/Firmante';
import {
  CIERRES,
  desdeAhora,
  RANKING,
  RANKING_VACIO,
  SEMESTRE,
  TABLERO_COMUNIDAD,
  TABLERO_DIRECCION,
  TABLERO_ESTUDIANTE,
  TABLERO_ESTUDIANTE_VACIO,
  TABLERO_FIRMANTE,
  TABLERO_FIRMANTE_VACIO,
} from './datos';
import { Muestra, Rejilla, Rotulo, Seccion } from './piezas';

const HORA = 3_600_000;
const ACTUALIZADO = new Date(desdeAhora(-20_000)).getTime();

const LINEAS: [string, MiniPaso[]][] = [
  ['En revisión', TABLERO_ESTUDIANTE.tramites[0]?.pasos ?? []],
  ['Observada', TABLERO_ESTUDIANTE.tramites[1]?.pasos ?? []],
  ['Aprobada, con un paso omitido', TABLERO_ESTUDIANTE.tramites[2]?.pasos ?? []],
  [
    'Rechazada',
    [
      { orden: 1, rol: 'TUTOR', estado: 'firmado' },
      { orden: 2, rol: 'DIRECTOR', estado: 'rechazado' },
    ],
  ],
];

/** Las piezas sueltas del centro de mando, en cada estado. */
export function PiezasMando() {
  return (
    <Seccion
      id="mando"
      titulo="Piezas del centro de mando"
      bajada="Cifras en monoespaciada, gráficos en SVG hecho a mano y brillo solo en lo vivo."
    >
      <Rejilla>
        <Muestra nombre="EnVivo · PuntoVivo" nota="Los tableros se refrescan solos cada minuto.">
          <div className="flex flex-wrap items-center gap-4">
            <EnVivo actualizado={ACTUALIZADO} />
            <PuntoVivo />
          </div>
        </Muestra>
        <Muestra nombre="Contador" nota="Cuenta desde 0 al entrar en vista.">
          <Contador valor={27} className="text-[56px] leading-none font-medium" />
        </Muestra>
        <Muestra ancha nombre="DatoPrincipal · CifraMenor" nota="Una cifra grande por tablero.">
          <DatoPrincipal
            id="galeria-dato"
            etiqueta={`Participación · ${SEMESTRE.codigo}`}
            valor={27}
            unidad="de 121 estudiantes"
            frase="El 22 % de la escuela fue a al menos un evento con permiso aprobado."
            lateral={<CifraMenor etiqueta="solicitudes abiertas">19</CifraMenor>}
          />
        </Muestra>
        <Muestra nombre="Pieza · Etiqueta" nota="Etiqueta, contenido, frase y enlace.">
          <Pieza
            id="galeria-pieza"
            etiqueta="Tiempo de respuesta"
            accesorio={<Trophy aria-hidden className="size-4 text-texto-3" />}
            frase="Promedio de tus últimas 18 decisiones."
            enlace={{ a: '/bandeja', texto: 'Ir a la bandeja' }}
          >
            <p className="font-cifra text-[32px] font-medium">25 h</p>
          </Pieza>
          <Etiqueta>Etiqueta suelta</Etiqueta>
        </Muestra>
        <Muestra nombre="Barras" nota="Valores escritos sobre cada barra; una resaltada.">
          <Barras
            titulo="Eventos por mes"
            datos={[
              { clave: 'a', etiqueta: 'Ago', valor: 1 },
              { clave: 's', etiqueta: 'Set', valor: 2 },
              { clave: 'o', etiqueta: 'Oct', valor: 3 },
              { clave: 'n', etiqueta: 'Nov', valor: 2 },
              { clave: 'd', etiqueta: 'Dic', valor: 3, resaltada: true },
            ]}
          />
        </Muestra>
        <Muestra nombre="BarraH" nota="Normal, resaltada, vacía y llena.">
          <div className="flex flex-col gap-3">
            <BarraH fraccion={0.45} />
            <BarraH fraccion={0.8} resaltada />
            <BarraH fraccion={0} />
            <BarraH fraccion={1} />
          </div>
        </Muestra>
        <Muestra nombre="Anillo" nota="Fracción de un total (apoyo frente al presupuesto).">
          <div className="flex flex-wrap items-center gap-6">
            <Anillo fraccion={0.11}>
              <span className="font-cifra text-[15px]">11 %</span>
            </Anillo>
            <Anillo fraccion={0.72}>
              <span className="font-cifra text-[15px]">72 %</span>
            </Anillo>
            <span className="font-cifra text-[24px]">{enSoles(1600)}</span>
          </div>
        </Muestra>
        <Muestra nombre="MiniLinea" nota="Un punto por paso; el actual brilla y late.">
          <div className="flex flex-col gap-3">
            {LINEAS.map(([rotulo, pasos]) => (
              <div key={rotulo} className="flex items-center justify-between gap-4">
                <Rotulo>{rotulo}</Rotulo>
                <MiniLinea pasos={pasos} />
              </div>
            ))}
          </div>
        </Muestra>
        <Muestra nombre="CuentaRegresiva" nota="Con menos de 48 h está viva: segundos y brillo.">
          <div className="flex flex-col gap-2">
            {(
              [
                ['Faltan días', 12 * 24 * HORA],
                ['Menos de 48 h', 19 * HORA],
                ['Cerró', -HORA],
              ] as const
            ).map(([rotulo, ms]) => (
              <div key={rotulo} className="flex items-center justify-between gap-4">
                <Rotulo>{rotulo}</Rotulo>
                <CuentaRegresiva hasta={desdeAhora(ms)} />
              </div>
            ))}
          </div>
        </Muestra>
        <Muestra nombre="Semaforo" nota="Color y texto; el rojo late.">
          <div className="flex flex-col gap-2">
            <Semaforo luz="verde" conTexto />
            <Semaforo luz="ambar" conTexto />
            <Semaforo luz="rojo" conTexto />
          </div>
        </Muestra>
        <Muestra ancha nombre="LineaTemporal" nota="El semestre con el marcador de hoy.">
          <LineaTemporal semestre={SEMESTRE} eventos={TABLERO_ESTUDIANTE.eventos} />
        </Muestra>
        <Muestra
          ancha
          nombre="PiezaRanking"
          nota="Entre promociones, nunca personas. La tuya se resalta."
        >
          <PiezaRanking ranking={RANKING} id="galeria-ranking" ancha />
        </Muestra>
        <Muestra nombre="PiezaRanking (vacía)">
          <PiezaRanking ranking={RANKING_VACIO} id="galeria-ranking-vacio" />
        </Muestra>
        <Muestra nombre="PiezaCierres (vacía)">
          <PiezaCierres cierres={[]} />
        </Muestra>
        <Muestra ancha nombre="PiezaCierres">
          <PiezaCierres cierres={CIERRES} />
        </Muestra>
        <Muestra ancha nombre="Rejilla (del tablero) · Aparece">
          <RejillaTablero>
            {[0, 1].map((i) => (
              <Aparece key={i} orden={i}>
                <Pieza id={`galeria-rejilla-${i}`} etiqueta={`Pieza ${i + 1}`}>
                  <p className="font-cifra text-[28px]">{cifra(1200 * (i + 1))}</p>
                </Pieza>
              </Aparece>
            ))}
          </RejillaTablero>
        </Muestra>
        <Muestra ancha nombre="EsqueletoTablero">
          <EsqueletoTablero />
        </Muestra>
        <Muestra ancha nombre="ErrorTablero">
          <ErrorTablero error={new TypeError('Failed to fetch')} reintentar={() => undefined} />
        </Muestra>
      </Rejilla>
    </Seccion>
  );
}

const TABLEROS = {
  estudiante: { texto: 'Estudiante', vacio: false },
  'estudiante-vacio': { texto: 'Estudiante, sin datos', vacio: true },
  firmante: { texto: 'Firmante', vacio: false },
  'firmante-vacio': { texto: 'Firmante, sin datos', vacio: true },
  direccion: { texto: 'Dirección', vacio: false },
  comunidad: { texto: 'Comunidad', vacio: false },
} as const;
type Cual = keyof typeof TABLEROS;

/** Los tableros del Inicio completos, con datos de ejemplo (uno a la vez). */
export function Tableros() {
  const [cual, setCual] = useState<Cual>('estudiante');
  return (
    <Seccion
      id="tableros"
      titulo="Tableros del Inicio"
      bajada="Los cuatro tableros, con datos y sin ellos, tal como los arma el Inicio."
    >
      <div role="radiogroup" aria-label="Tablero" className="flex flex-wrap gap-2">
        {(Object.keys(TABLEROS) as Cual[]).map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={cual === c}
            onClick={() => {
              setCual(c);
            }}
            className={cx(
              'se-presiona min-h-11 rounded-full border px-4 text-[14px] font-medium',
              cual === c
                ? 'border-acento bg-acento/15 text-texto'
                : 'border-borde-fuerte text-texto-2 hover:text-texto',
            )}
          >
            {TABLEROS[c].texto}
          </button>
        ))}
      </div>
      <div key={cual}>
        {cual === 'estudiante' && <TableroEstudiante datos={TABLERO_ESTUDIANTE} />}
        {cual === 'estudiante-vacio' && <TableroEstudiante datos={TABLERO_ESTUDIANTE_VACIO} />}
        {cual === 'firmante' && <TableroFirmante datos={TABLERO_FIRMANTE} />}
        {cual === 'firmante-vacio' && <TableroFirmante datos={TABLERO_FIRMANTE_VACIO} />}
        {cual === 'direccion' && <TableroDireccion datos={TABLERO_DIRECCION} firma />}
        {cual === 'comunidad' && <TableroComunidad datos={TABLERO_COMUNIDAD} />}
      </div>
    </Seccion>
  );
}
