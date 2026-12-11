---
name: convoca-ui
description: Sistema visual de Convoca. Léela antes de crear o modificar cualquier pantalla o componente de apps/web.
---

# Convoca UI

Fuente única del sistema visual. La referencia viva es la galería **`/ui`**
(`src/pantallas/Galeria.tsx` y `src/pantallas/galeria/`): cada componente en cada estado.
**Ningún componente existe si no está en la galería** (`e2e/galeria.spec.ts` lo comprueba).

## Dirección

Convoca es de la **EFPISC** (Escuela de Formación Profesional de Ingeniería de Sistemas y
Computación) de la **UNDAC**. Toda la aplicación tiene una sola cara, **futurista y precisa**:
tinta profunda, retícula fina, transparencias por niveles, cifras en monoespaciada y
movimiento con propósito. Lo futurista sale de la precisión, no del adorno.

Prohibido: degradados morados, neón decorativo, manchas de color de fondo, texto sobre
fondos que bajen el contraste, desenfoque en tarjetas, animaciones que retrasen una acción,
`blue-*`/`indigo-*`/`purple-*` de Tailwind (la paleta por defecto está borrada).

Nombre de la escuela: en espacios chicos **«EFPISC · UNDAC»**; donde hay espacio, el nombre
completo. Los datos están en `ESCUELA` (`@convoca/compartido`): nunca se escriben a mano.

## Tokens (semánticos)

Los valores del tema viven en `:root` de `src/index.css`; los componentes solo usan los
nombres semánticos. Un **tema claro** futuro solo reasigna esas variables en
`[data-tema='claro']` (y vuelve a pasar la tabla de contraste): ningún componente cambia.

| Token                                         | Clase            | Uso                                                                 |
| --------------------------------------------- | ---------------- | ------------------------------------------------------------------- |
| `fondo`                                       | `bg-fondo`       | Lienzo de tinta (#070B15). Lo pone `<Fondo>`                        |
| `superficie`                                  | `bg-superficie`  | Capa 1 (ver Capas)                                                  |
| `elevada`                                     | `bg-elevada`     | Capa 2                                                              |
| `flotante`                                    | `capa-flotante`  | Capa 3, con desenfoque                                              |
| `borde`, `borde-fuerte`                       | `border-borde`   | Líneas de 1 px; controles y separadores                             |
| `texto`                                       | `text-texto`     | Texto principal                                                     |
| `texto-2`                                     | `text-texto-2`   | Secundario (bajadas, metadatos). AA en todas las capas              |
| `texto-3`                                     | `text-texto-3`   | Iconos de apoyo, marcadores, desactivado. **Nunca** texto necesario |
| `invertido`                                   | `text-invertido` | Texto sobre rellenos de color (botón principal, aprobar)            |
| `acento`, `acento-hondo`                      | `bg-acento`      | Cian de la EFPISC: acción principal, foco, lo activo                |
| `vivo`                                        | `bg-vivo`        | El cian con más luz: lo que brilla                                  |
| `aprobado`, `observado`, `rechazado`, `apoyo` |                  | Estados, del escudo de la UNDAC                                     |
| `presencial`, `virtual`, `hibrido`            |                  | Franja de modalidad (siempre con texto)                             |
| `marca-*`                                     |                  | Colores exactos de los logos: solo ilustración, nunca texto         |

Transparencias sobre un token: `bg-texto/6` (hover), `bg-acento/15` (activo). Nunca un color
literal en un componente.

## Color de la marca

- **Cian EFPISC** (logo #0FBBE6 → `acento` #2CC6EF, `vivo` #6BE6FF): todo lo activo. Un solo
  acento por pantalla: la acción principal.
- **Escudo UNDAC** (verde #25651B, oro #E1D319, rojo #AA291D, azul #1570D9), aclarados para
  leerse sobre tinta: `aprobado` #5FC777, `observado` #E9C24F, `rechazado` #F2766A, `apoyo`
  #6FA9F2. Los estados de un trámite hablan con los colores de la universidad.
- Logos: `src/assets/marca/` (`undac`, `efpisc` y `-blanco` para usos monocromos). En la
  interfaz se usan los `.webp` de 192 px de alto (nítidos hasta 64 px en 3x y 96 px en 2x) con
  `<Logos alto={…}>`. Más grande que eso hace falta un original de mayor resolución.

## Capas (transparencias por niveles)

| Nivel | Clase           | Opacidad                | Cuándo                                                                                                        |
| ----- | --------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------- |
| 1     | `bg-superficie` | 72 %                    | Tarjetas, paneles, piezas del tablero, barra lateral. La retícula se ve a través                              |
| 2     | `bg-elevada`    | 94 %                    | Lo que va **encima** de una capa 1: campos, firmas, filas destacadas, la tarjeta del login                    |
| 3     | `capa-flotante` | 84 % + desenfoque 14 px | Lo que flota sobre contenido que **se mueve por debajo**: barra superior, navegación inferior, menús, modales |

- El **desenfoque (`backdrop-filter`) va solo en la capa 3**. Nunca en tarjetas: en celulares
  baratos el desenfoque por todas partes se arrastra.
- Sin sombras difusas: la profundidad son las capas y los bordes de 1 px.
- **Contraste AA verificado**: la sección «Capas y contraste» de `/ui` lo calcula con los
  tokens reales sobre el peor fondo (luz alta + dos líneas de la retícula), y para la capa 3
  también con texto claro pasando por debajo. El e2e falla si una combinación no cumple. Si
  cambias un token, mira esa tabla.

## Brillo (solo lo vivo y lo activo)

Brillan, y nada más:

1. El indicador **en vivo** (`PuntoVivo`, `EnVivo`).
2. El **paso actual** de una cadena (`LineaTramite`, `MiniLinea`): clase `latido-vivo`.
3. El **foco** (`:focus-visible`: contorno cian con halo, estático).
4. El **botón principal al pasar el cursor** (`brillo-hover`, ya incluido en `Boton`).

Además, una cuenta regresiva de menos de 48 h (es lo vivo de un cierre). Nada estático brilla:
ni títulos, ni bordes, ni gráficos, ni iconos. El semáforo rojo late (`latido`) sin brillo. Si
dudas, no brilla.

## Tipografía

- Títulos: Bricolage Grotesque 600, tracking -0.01em (el nombre «Convoca», -0.03em).
- Cuerpo: Inter 15 px, interlineado 1.5.
- **JetBrains Mono** (`font-cifra`): cifras, códigos de solicitud, fechas de firmas, rótulos
  técnicos («PASO 02», «#capas»). El dato principal de un tablero, 56–88 px.
- Etiquetas: 11–12 px, mayúsculas, tracking 0.08em, `text-texto-2`.

## Forma

- Radios: 12 px tarjetas, 8 px controles, 6 px chips.
- Espaciado sobre base de 12 px. Retícula del fondo: 24 px, más marcada cada 96 px.
- Objetivos táctiles de 44 px; se diseña primero a 375 px.

## Movimiento (sistema)

Cada cosa que se mueve tiene nombre y duración (`src/ui/movimiento.ts` para motion e
`index.css` para CSS). **Solo se animan `transform` y `opacity`.**

| Nombre    | Cifra                           | Dónde                                           | Cómo                                |
| --------- | ------------------------------- | ----------------------------------------------- | ----------------------------------- |
| pagina    | 260 ms, sube 10 px              | Cada pantalla al entrar (Marco, login, galería) | `variantesPagina`                   |
| aparicion | 360 ms, sube 16 px, una vez     | Bloques que asoman al hacer scroll              | `<Aparece>`                         |
| cascada   | 40 ms entre, 220 ms cada uno    | Listas, nodos de la línea de firmas             | `<Cascada>`, `variantesLista`       |
| hover     | 150 ms, sube 2 px               | Tarjetas enlazadas                              | clase `se-eleva`                    |
| presion   | 90 ms, escala 0,97              | Botones y destinos                              | clase `se-presiona` (ya en `Boton`) |
| contador  | 900 ms                          | Cifras de los tableros                          | `<Contador>`                        |
| sello     | 520 ms, cae girado y se asienta | `SelloConstancia`                               | `MOVIMIENTO.sello`                  |
| latido    | 1,8 s en bucle                  | Solo lo vivo                                    | `latido-vivo`, `latido`             |
| paralaje  | hasta 60 px                     | La retícula del fondo                           | `<Fondo>`                           |
| indicador | 240 ms                          | La marca del destino activo se desliza          | `layoutId` en `Navegacion`          |

- Los colores cambian **sin transición** (hover de fondo o borde): instantáneo y barato.
- **Nada retrasa una acción**: sin animaciones de salida que hagan esperar, sin bloquear clics.
- Con `prefers-reduced-motion` todo queda quieto y sigue funcionando (MotionConfig
  `reducedMotion="user"` + el bloque final de `index.css`): cifras finales, sin paralaje, sin
  latidos.
- Rendimiento: `make rendimiento` mide navegación y scroll con la CPU 4× más lenta. Si algo se
  arrastra, se simplifica (menos cosas animándose a la vez; nunca más desenfoque).

## Estructura común (todas las pantallas)

- `<Fondo>`: capa fija con tinta, luz alta neutra y retícula en paralaje.
- Móvil: barra superior flotante con `<Marca>` (logos + «Convoca» + «EFPISC · UNDAC»),
  campana y salir; navegación inferior flotante (`NavInferior`).
- Escritorio: barra lateral capa 1 con `<Marca>`, `NavLateral` y `Persona`; arriba, el nombre
  completo de la escuela y la campana.
- Contenido: `max-w-5xl` (el Inicio, `max-w-6xl`); entra con `pagina`.
- `<Pie>`: logos en blanco, nombre completo, facultad, universidad y ciudad.
- Login (`/entrar`): el primer contacto con la escuela. Logos, «Convoca», qué hace, y el
  formulario en capa 2. Nada de texto sobre el sello u otro adorno.

## Firma de Convoca

- **SelloConstancia**: timbre circular de precisión (corona de 72 marcas como un dial, texto
  en el anillo, visto, «APROBADA», código y fecha en monoespaciada), color `aprobado`. Cae como
  un timbre al asomar. `decorativo` lo oculta a los lectores de pantalla.
- **LineaTramite**: riel vertical; cada nodo con rótulo técnico («ENVÍO», «PASO 02») y anillo
  con relleno tenue del color de su decisión; tramo sólido si ya pasó, punteado si falta. El
  paso actual es cian, brilla y late. Cada firma: quién, cuándo (monoespaciada) y comentario.
- **MiniLinea**: la misma cadena en horizontal, un punto por paso.

## Centro de mando (el Inicio)

- Se entiende en cinco segundos: un dato principal grande con su frase y como mucho cuatro o
  cinco piezas. Si una pieza necesita leyenda larga, sobra.
- Cada pieza: etiqueta, cifra o gráfico, frase de qué significa y, si aplica, un enlace.
- Gráficos en **SVG hecho a mano** (`ui/mando/`), sin librería (preguntar antes de agregar
  una). Valores escritos en el gráfico; el color nunca es lo único que distingue.
- Datos reales (`/api/tableros/*`); con pocos datos, estado vacío. Ranking entre
  **promociones**, nunca entre personas.

## Reglas que no se rompen

- Todo componente nuevo entra a la galería en todos sus estados, o no existe.
- Todo estado vacío: ilustración sencilla, frase y acción. Esqueletos, nunca spinners.
- EstadoChip: color + icono + texto, siempre los tres.
- Contraste AA en cada capa; el color nunca es lo único que transmite el significado.
- Textos en español, de tú, sin jerga técnica: «Te falta adjuntar la constancia», no «Error 422».
- Iconos de lucide-react; nada de emojis como iconos.
- Capturas de cada etapa del rediseño: `make capturas-rediseno R=rN` → `docs/rediseno/rN/`.
