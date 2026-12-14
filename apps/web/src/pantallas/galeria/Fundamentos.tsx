import { Check, Send, X } from 'lucide-react';
import { m } from 'motion/react';
import { useMemo } from 'react';
import { Boton } from '../../ui/Boton';
import { Cascada, ElementoCascada } from '../../ui/Cascada';
import { cx } from '../../ui/cx';
import { Aparece } from '../../ui/mando/Aparece';
import { Contador } from '../../ui/mando/Contador';
import { PuntoVivo } from '../../ui/mando/EnVivo';
import { MOVIMIENTO, variantesPagina } from '../../ui/movimiento';
import { SelloConstancia } from '../../ui/SelloConstancia';
import { medirCapas, medirRellenos } from './contraste';
import { Muestra, Rejilla, Repetir, Rotulo, Seccion } from './piezas';

const COLORES: { grupo: string; tokens: { token: string; uso: string }[] }[] = [
  {
    grupo: 'Superficies',
    tokens: [
      { token: 'fondo', uso: 'Lienzo de tinta, con la retícula' },
      { token: 'superficie', uso: 'Nivel 1: tarjetas y paneles' },
      { token: 'elevada', uso: 'Nivel 2: controles, login' },
      { token: 'flotante', uso: 'Nivel 3: barras, menús, modales' },
      { token: 'borde', uso: 'Líneas de 1 px' },
      { token: 'borde-fuerte', uso: 'Controles y separadores' },
    ],
  },
  {
    grupo: 'Texto',
    tokens: [
      { token: 'texto', uso: 'Principal' },
      { token: 'texto-2', uso: 'Secundario' },
      { token: 'texto-3', uso: 'Iconos y desactivado' },
      { token: 'invertido', uso: 'Sobre rellenos de color' },
    ],
  },
  {
    grupo: 'Acento y vivo (cian EFPISC)',
    tokens: [
      { token: 'acento', uso: 'Acción principal, foco' },
      { token: 'acento-hondo', uso: 'Acento presionado' },
      { token: 'vivo', uso: 'Lo vivo y lo activo (brilla)' },
    ],
  },
  {
    grupo: 'Estados (escudo UNDAC)',
    tokens: [
      { token: 'aprobado', uso: 'Verde del escudo' },
      { token: 'observado', uso: 'Oro de la llama' },
      { token: 'rechazado', uso: 'Rojo del cuartel' },
      { token: 'apoyo', uso: 'Azul del libro' },
    ],
  },
  {
    grupo: 'Marca (solo ilustración)',
    tokens: [
      { token: 'marca-efpisc', uso: 'Cian del logo EFPISC' },
      { token: 'marca-undac-azul', uso: 'Azul del escudo' },
      { token: 'marca-undac-oro', uso: 'Oro del escudo' },
      { token: 'marca-undac-verde', uso: 'Verde del escudo' },
      { token: 'marca-undac-rojo', uso: 'Rojo del escudo' },
    ],
  },
];

function Colores() {
  const valores = useMemo(() => {
    const estilo = getComputedStyle(document.documentElement);
    return Object.fromEntries(
      COLORES.flatMap((g) => g.tokens).map(({ token }) => [
        token,
        estilo.getPropertyValue(`--${token}`).trim(),
      ]),
    );
  }, []);
  return (
    <div className="flex flex-col gap-6">
      {COLORES.map((g) => (
        <div key={g.grupo} className="flex flex-col gap-3">
          <Rotulo>{g.grupo}</Rotulo>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {g.tokens.map(({ token, uso }) => (
              <li key={token} className="flex flex-col gap-2">
                <span
                  aria-hidden
                  className="h-14 rounded-control border border-borde-fuerte"
                  style={{ background: `var(--${token})` }}
                />
                <span className="font-cifra text-[12px] text-texto">{token}</span>
                <span className="font-cifra text-[11px] text-texto-2">{valores[token]}</span>
                <span className="text-[12px] text-texto-2">{uso}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

const fijo = (n: number) => n.toFixed(2);

function TablaContraste() {
  const filas = useMemo(() => medirCapas(), []);
  const rellenos = useMemo(() => medirRellenos(), []);
  const fallas =
    filas.reduce((n, f) => n + f.medidas.filter((m) => !m.cumple).length, 0) +
    rellenos.filter((r) => !r.cumple).length;
  const tokens = filas[0]?.medidas.map((m) => m.token) ?? [];

  return (
    <div className="flex flex-col gap-4" data-testid="contraste" data-fallas={fallas}>
      <p className="text-[14px] text-texto-2">
        Calculado aquí mismo con los valores reales de los tokens, sobre el peor fondo posible (luz
        alta + dos líneas de la retícula superpuestas). Mínimo 4,5:1 para texto y 3:1 para texto-3.{' '}
        <strong className={fallas === 0 ? 'text-aprobado' : 'text-rechazado'}>
          {fallas === 0 ? 'Todo cumple AA.' : `${fallas} combinaciones no cumplen.`}
        </strong>
      </p>
      <div
        tabIndex={0}
        role="region"
        aria-label="Contraste de cada capa"
        className="overflow-x-auto rounded-tarjeta border border-borde bg-superficie"
      >
        <table className="w-full text-left font-cifra text-[12px]">
          <thead className="text-texto-2">
            <tr className="border-b border-borde">
              <th className="p-3 font-medium">capa / debajo</th>
              {tokens.map((t) => (
                <th key={t} className="p-3 font-medium whitespace-nowrap">
                  {t.slice(2)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={`${f.capa}-${f.fondo}`} className="border-b border-borde last:border-0">
                <th className="p-3 font-medium whitespace-nowrap">
                  {f.capa} <span className="text-texto-2">/ {f.fondo}</span>
                </th>
                {f.medidas.map((m) => (
                  <td
                    key={m.token}
                    className={cx(
                      'p-3 whitespace-nowrap',
                      m.cumple ? 'text-texto' : 'text-rechazado',
                    )}
                  >
                    {m.cumple ? (
                      <Check aria-label="cumple" className="mr-1 inline size-3.5 text-aprobado" />
                    ) : (
                      <X aria-label="no cumple" className="mr-1 inline size-3.5" />
                    )}
                    {fijo(m.valor)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-wrap gap-2">
        {rellenos.map((r) => (
          <li
            key={r.relleno}
            className="inline-flex items-center gap-2 rounded-chip px-2.5 py-1 font-cifra text-[12px] text-invertido"
            style={{ background: `var(${r.relleno})` }}
          >
            invertido sobre {r.relleno.slice(2)} · {fijo(r.valor)}
            {!r.cumple && ' ✗'}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Capas() {
  const niveles = [
    {
      clase: 'bg-superficie',
      nombre: 'superficie · nivel 1',
      uso: 'Tarjetas, paneles, piezas del tablero, la barra lateral. Sin desenfoque: la retícula se ve a través.',
    },
    {
      clase: 'bg-elevada',
      nombre: 'elevada · nivel 2',
      uso: 'Lo que va encima de un panel: campos, filas destacadas, firmas, la tarjeta del login.',
    },
    {
      clase: 'capa-flotante',
      nombre: 'flotante · nivel 3',
      uso: 'Lo que flota sobre contenido que se mueve: barra superior, navegación inferior, menús, modales. La única con desenfoque.',
    },
  ];
  return (
    <div className="relative overflow-hidden rounded-tarjeta border border-borde p-4 sm:p-6">
      <div aria-hidden className="reticula absolute inset-0" />
      <div className="relative grid gap-3 md:grid-cols-3">
        {niveles.map((n) => (
          <div key={n.nombre} className={cx('rounded-tarjeta border border-borde p-4', n.clase)}>
            <p className="font-cifra text-[12px] text-acento">{n.nombre}</p>
            <p className="mt-2 text-[14px] text-texto">{n.uso}</p>
            <p className="mt-1 text-[13px] text-texto-2">Texto secundario sobre esta capa.</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function Tipografia() {
  return (
    <div className="flex flex-col gap-4 rounded-tarjeta border border-borde bg-superficie p-5">
      <p className="font-titulo text-[44px] leading-none font-semibold tracking-[-0.03em]">
        Convoca
      </p>
      <p className="text-[28px] font-titulo font-semibold">Título de pantalla · Bricolage 600</p>
      <p className="max-w-xl">
        Cuerpo en Inter 15 px con interlineado 1,5. De tú, sin jerga: «Te falta adjuntar la
        constancia», no «Error 422».
      </p>
      <p className="text-texto-2">Secundario: bajadas, metadatos y fechas.</p>
      <p className="font-cifra text-[40px] leading-none font-medium tabular-nums">27 · S/ 1,600</p>
      <p className="font-cifra text-[11px] tracking-[0.08em] text-texto-2 uppercase">
        Etiqueta técnica · JetBrains Mono · HACKATON-2026-000007
      </p>
    </div>
  );
}

function Brillo() {
  return (
    <Rejilla>
      <Muestra nombre="PuntoVivo" nota="Lo vivo late: una onda que crece y se apaga.">
        <span className="inline-flex items-center gap-3 text-[14px]">
          <PuntoVivo /> En vivo
        </span>
      </Muestra>
      <Muestra nombre=".latido-vivo" nota="El paso actual de una cadena.">
        <span className="latido-vivo inline-flex size-7 items-center justify-center rounded-full border border-vivo bg-vivo/15 text-vivo">
          <Send aria-hidden className="size-4" />
        </span>
      </Muestra>
      <Muestra nombre=":focus-visible" nota="El foco: contorno cian con halo. Navega con Tab.">
        <div className="flex gap-2">
          <Boton>Enfócame con Tab</Boton>
          <span className="inline-flex min-h-11 items-center rounded-control border border-borde-fuerte bg-elevada px-4 font-medium outline-2 outline-offset-2 outline-vivo shadow-[0_0_12px_1px_color-mix(in_srgb,var(--vivo)_45%,transparent)]">
            Así se ve
          </span>
        </div>
      </Muestra>
      <Muestra nombre=".brillo-hover" nota="Solo el botón principal brilla al pasar el cursor.">
        <div className="flex gap-2">
          <Boton variante="principal">Pasa el cursor</Boton>
          <span className="brillo-hover inline-flex min-h-11 items-center rounded-control border border-vivo bg-vivo px-4 font-semibold text-invertido [&::after]:opacity-100">
            Así se ve
          </span>
        </div>
      </Muestra>
    </Rejilla>
  );
}

const MOVIMIENTOS = [
  [
    'pagina',
    `${MOVIMIENTO.pagina.duracion * 1000} ms · sube ${MOVIMIENTO.pagina.desplazamiento} px`,
    'Entrada de cada pantalla (sin salida)',
  ],
  [
    'aparicion',
    `${MOVIMIENTO.aparicion.duracion * 1000} ms · sube ${MOVIMIENTO.aparicion.desplazamiento} px`,
    'Bloques que asoman al hacer scroll, una vez',
  ],
  [
    'cascada',
    `${MOVIMIENTO.cascada.paso * 1000} ms entre · ${MOVIMIENTO.cascada.duracion * 1000} ms cada uno`,
    'Listas y nodos de la línea de firmas',
  ],
  ['hover', '150 ms · sube 2 px', 'Tarjetas enlazadas (.se-eleva)'],
  ['presion', '90 ms · escala 0,97', 'Botones y destinos (.se-presiona)'],
  ['contador', `${MOVIMIENTO.contador.duracion * 1000} ms`, 'Cifras que cuentan desde 0'],
  ['sello', `${MOVIMIENTO.sello.duracion * 1000} ms · cae girado`, 'El sello de aprobación'],
  ['latido', '1,8 s, en bucle', 'Solo lo vivo'],
] as const;

function Movimiento() {
  return (
    <div className="flex flex-col gap-6">
      <div
        tabIndex={0}
        role="region"
        aria-label="Movimientos del sistema"
        className="overflow-x-auto rounded-tarjeta border border-borde bg-superficie"
      >
        <table className="w-full text-left text-[13px]">
          <tbody>
            {MOVIMIENTOS.map(([nombre, cifra, uso]) => (
              <tr key={nombre} className="border-b border-borde last:border-0">
                <th className="p-3 font-cifra font-medium text-acento">{nombre}</th>
                <td className="p-3 font-cifra whitespace-nowrap">{cifra}</td>
                <td className="p-3 text-texto-2">{uso}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Rejilla>
        <Muestra nombre="pagina">
          <Repetir>
            <m.div
              {...variantesPagina}
              className="rounded-tarjeta border border-borde bg-superficie p-4"
            >
              Una pantalla que entra.
            </m.div>
          </Repetir>
        </Muestra>
        <Muestra nombre="Aparece" nota="Aparición al hacer scroll.">
          <Repetir>
            <Aparece className="rounded-tarjeta border border-borde bg-superficie p-4">
              Un bloque que asoma.
            </Aparece>
          </Repetir>
        </Muestra>
        <Muestra nombre="Cascada" nota="Con ElementoCascada.">
          <Repetir>
            <Cascada className="flex flex-col gap-2">
              {['Primero', 'Segundo', 'Tercero', 'Cuarto'].map((t) => (
                <ElementoCascada
                  key={t}
                  className="rounded-control border border-borde bg-superficie px-3 py-2"
                >
                  {t}
                </ElementoCascada>
              ))}
            </Cascada>
          </Repetir>
        </Muestra>
        <Muestra nombre="Contador">
          <Repetir>
            <Contador valor={1248} className="text-[44px] font-medium" />
          </Repetir>
        </Muestra>
        <Muestra nombre="hover · presion" nota="Pasa el cursor por la tarjeta; pulsa el botón.">
          <div className="flex flex-wrap items-center gap-3">
            <span className="se-eleva inline-block rounded-tarjeta border border-borde bg-superficie p-4">
              Tarjeta
            </span>
            <Boton>Púlsame</Boton>
          </div>
        </Muestra>
        <Muestra nombre="sello">
          <Repetir>
            <SelloConstancia codigo="HACKATON-2026-000007" fecha="2026-12-05T15:00:00Z" />
          </Repetir>
        </Muestra>
      </Rejilla>
    </div>
  );
}

export function Fundamentos() {
  return (
    <>
      <Seccion
        id="color"
        titulo="Color"
        bajada="Tema oscuro por defecto con tokens semánticos: un tema claro solo reasigna las variables de :root."
      >
        <Colores />
      </Seccion>
      <Seccion
        id="capas"
        titulo="Capas y contraste"
        bajada="Tres niveles de superficie translúcida. El desenfoque va solo en la capa flotante."
      >
        <Capas />
        <TablaContraste />
      </Seccion>
      <Seccion id="tipografia" titulo="Tipografía">
        <Tipografia />
      </Seccion>
      <Seccion
        id="brillo"
        titulo="Brillo"
        bajada="Solo lo vivo y lo activo: el indicador en vivo, el paso actual, el foco y el botón principal al pasar el cursor."
      >
        <Brillo />
      </Seccion>
      <Seccion
        id="movimiento"
        titulo="Movimiento"
        bajada="Cada movimiento tiene nombre y duración. Solo transform y opacity; con «reducir movimiento» todo queda quieto."
      >
        <Movimiento />
      </Seccion>
    </>
  );
}
