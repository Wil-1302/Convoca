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
- Logos: `src/assets/marca/` (`undac`, `efpisc` y `-blanco` para usos monocromos), siempre con
  `<Logos alto={…}>`: ofrece 64, 112 y 192 px de alto con `srcset` y el navegador baja el
  justo (`scripts/logos.py` regenera los chicos). Nítidos hasta 64 px en 3x y 96 px en 2x; más
  grande hace falta un original de mayor resolución. `diferido` debajo del pliegue (el pie);
  `decorativo` cuando el nombre escrito va al lado (la marca): no se leen dos veces.
- Favicon e iconos de la app: la marca de Convoca (el sello con el visto cian), no los escudos,
  que a 16–32 px no se leen. Fuente en `scripts/iconos/`, se generan con `scripts/iconos.sh`.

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
- **JetBrains Mono** (`font-cifra`): cifras, códigos de trámite, fechas de firmas, rótulos
  técnicos («PASO 02», «#capas»).
- Las fuentes llegan recortadas (`scripts/fuentes.py`, `src/fuentes.css`): solo los caracteres
  del castellano y **pesos 400 a 600**. Nada pide 700 (`strong`, `b` y `th` van en 600); un
  peso o un caracter nuevo se agrega en el script, no importando otra fuente.

Escala (px), y nada fuera de ella:

| Tamaño  | Uso                                                          |
| ------- | ------------------------------------------------------------ |
| 11–12   | Etiquetas y rótulos (mayúsculas, tracking 0.08em, `texto-2`) |
| 13      | Metadatos, notas, ayudas de campo                            |
| 14      | Texto secundario, bajadas de piezas, botones de filtro       |
| 15      | Cuerpo (el `html`)                                           |
| 17–18   | Títulos de bloque: h2/h3 dentro de una tarjeta o panel       |
| 20–24   | Títulos de tarjeta destacada, del dialogo, del sello         |
| 28 / 32 | Título de pantalla (h1): celular / desde `sm`                |
| 34–44   | Portadas: la galería, el login                               |
| 28–40   | Cifras secundarias de un tablero (`font-cifra`)              |
| 56–88   | El dato principal de un tablero (`font-cifra`)               |

## Forma

- Radios: solo los tokens: `rounded-tarjeta` (12 px), `rounded-control` (8 px), `rounded-chip`
  (6 px) y `rounded-full` para puntos y anillos. Nunca `rounded-[…]` ni `rounded-md`.
- Espaciado en la retícula de 4 px de Tailwind: dentro de un control, pasos de 2–8 px
  (`gap-1.5`, `px-3`); entre piezas 12–16 px (`gap-3`, `gap-4`); entre bloques 24 px o más.
  Sin valores arbitrarios (`p-[…]`) salvo las zonas seguras del sistema. Retícula del fondo:
  24 px, más marcada cada 96 px.
- Objetivos táctiles de 44 px. **Se diseña primero a 360 px** (el celular Android barato), y
  todo tiene que caber ahí sin desplazamiento lateral.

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

## Celular barato (rendimiento de carga)

El estudiante tipo abre Convoca en un Android barato con datos móviles. Perfil de prueba:
360 px, CPU 6× más lenta, 3G lenta (2 s de latencia, 50 kB/s). `make rendimiento` lo mide
(`e2e/carga.spec.ts`) y falla si se pasa del presupuesto; `make celular` corre ahí el guion v1
entero. Números y por qué, en `docs/rendimiento.md`.

- **Cada pantalla es su propio pedazo de JS** (`src/rutas.ts`). En el paquete principal solo
  van el login, el marco y la sesión: una pantalla nueva entra en `PANTALLAS` y `RUTAS`, nunca
  importada directo en `Aplicacion`.
- **Movimiento con `m.`, nunca `motion.`**: `LazyMotion strict` (main.tsx) lleva lo básico
  en el paquete principal y las animaciones de layout llegan aparte (`funciones-movimiento`).
  Un `motion.div` falla a propósito: traería toda la librería.
- Una dependencia nueva para la web se mide antes (`make rendimiento`): a 50 kB/s, cada 50 kB
  comprimidos son un segundo más.
- Mientras llega una pantalla, `PantallaCargando` (esqueleto). Si su JS no llega (sin señal),
  `LimiteDeError` lo dice con `PaginaError` en vez de dejarla en blanco.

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

## Ilustraciones, avisos y errores

- Un solo juego de ilustraciones (`ui/Ilustracion.tsx`, nombres en `ui/ilustraciones.ts`):
  trazo de 1,5 en tinta (`currentColor` con `texto-2`), **un solo acento cian**, sobre el mismo
  horizonte de cerros de Pasco. Sin rellenos de color, sin personas con cara, sin texto dentro.
  Un dibujo nuevo entra al `USOS` de la galería (un `Record`: sin uso no compila).
- Cada estado vacío usa `<Vacio ilustracion=…>`; nunca un párrafo suelto que diga «no hay».
- Páginas enteras que avisan: `PaginaAviso` (ilustración, rótulo técnico en monoespaciada,
  título corto, una frase y qué hacer). La 404 (`sendero`), el error general (`castillete`) y
  la pantalla que no se pudo bajar (`senal`) son `PaginaError` dentro de `LimiteDeError`.
- Sin conexión: `AvisoConexion` flota abajo sin mover nada; lo que se guarda queda en pausa y
  sale solo al volver la señal. Con conexión aparente no se reintenta solo (podría duplicar).

## Palabras

**Tono**: de tú, castellano del Perú (celular, no móvil; archivo, no fichero), frases cortas
que dicen qué pasó y qué hacer. Sin jerga técnica, sin inglés, sin códigos ni números de estado.

**Glosario**: una palabra por cosa en toda la interfaz, aunque el código diga otra:

| Se dice                | Nunca                         | Qué es (en el código)                                  |
| ---------------------- | ----------------------------- | ------------------------------------------------------ |
| trámite (el)           | solicitud, pedido, expediente | `solicitud`: lo que se llena y se firma                |
| tipo de trámite        | trámite (para el tipo)        | `tipoTramite`: permiso, visita técnica, movilidad…     |
| permiso                | autorización                  | lo que da un trámite aprobado para ir a un evento      |
| evento                 | convocatoria, actividad       | `evento`: hackatón, congreso, concurso de la cartelera |
| cartelera              | catálogo, agenda              | la lista de eventos                                    |
| periodo                | semestre, ciclo (el lapso)    | `periodo`: 26A, 26B, el tramo del año                  |
| semestre               | ciclo, nivel                  | `ciclo`: el nivel del estudiante (1.º a 10.º semestre) |
| estudiante             | alumno, usuario               | `ESTUDIANTE`                                           |
| cuenta                 | usuario, perfil               | `usuario`: el acceso de una persona                    |
| padrón                 | lista, nómina                 | `padron`: estudiantes de la escuela                    |
| bandeja                | pendientes, inbox             | lo que espera tu firma                                 |
| firma / firmar         | aprobación (para el acto)     | `aprobacion`: la decisión de un paso                   |
| paso                   | nivel, etapa                  | `nivel` de la cadena de firmas                         |
| cadena de firmas       | flujo, workflow               | los pasos de un tipo de trámite                        |
| observar / observación | devolver, rechazar parcial    | `OBSERVAR`: vuelve al estudiante para corregir         |
| aviso                  | notificación                  | `aviso` (la campana)                                   |
| código (de trámite)    | ID, número                    | `codigo`                                               |

Así lo dice la UNDAC: «periodo 26A» y «noveno semestre» (cuadros de mérito de e-UNDAC).

Los estados de un trámite van en masculino (Enviado, Observado, Aprobado, Rechazado, Cerrado):
hablan del trámite.

**Errores**: cada código de la API (`CODIGOS_ERROR` en `@convoca/compartido`) tiene su frase en
`MENSAJES_ERROR` (`utils/errores.ts`, un `Record`: un código nuevo no compila sin su mensaje).
`null` solo si la API ya trae la frase con el dato que importa (intentos que quedan, cuánto
esperar). «Te falta adjuntar la constancia», nunca «Error 422».

**Pestañas**: cada pantalla con su título, «Bandeja · Convoca» (`TITULOS` en `rutas.ts`).

## Accesibilidad

`e2e/accesibilidad.spec.ts` corre axe (WCAG 2.1 A y AA) en cada pantalla a 360 y 1280 px y en
los estados que abren algo encima; cero fallas serias o críticas. Además recorre con Tab:
todo se usa con teclado y el foco siempre se ve.

- Un `aria-label` nunca contradice el texto visible: si el enlace ya dice «Convoca», su nombre
  empieza por «Convoca» (mejor: sin `aria-label` y con un `sr-only` que complete).
- Botones solo con icono: `aria-label` siempre. Iconos junto a texto: `aria-hidden`.
- `dl` con `dt`/`dd` directos o envueltos en un solo `div`; nada en medio.
- Una zona que se desliza a los lados (tablas) lleva `tabIndex={0}`, `role="region"` y nombre.

## Reglas que no se rompen

- Todo componente nuevo entra a la galería en todos sus estados, o no existe.
- Todo estado vacío: ilustración sencilla, frase y acción. Esqueletos, nunca spinners.
- EstadoChip: color + icono + texto, siempre los tres.
- Contraste AA en cada capa; el color nunca es lo único que transmite el significado.
- Textos en español, de tú, con las palabras del glosario: «Te falta adjuntar la constancia»,
  no «Error 422».
- Iconos de lucide-react; nada de emojis como iconos.
- Capturas de cada etapa del rediseño: `make capturas-rediseno R=rN` → `docs/rediseno/rN/`.
