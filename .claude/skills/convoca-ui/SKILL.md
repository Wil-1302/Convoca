---
name: convoca-ui
description: Sistema visual de Convoca. Léela antes de crear o modificar cualquier pantalla o componente de apps/web.
---

# Convoca UI

Convoca lleva trámites institucionales y, a la vez, muestra cómo se mueve la escuela. Tiene
**dos caras** que comparten tipografía, retícula y reglas, pero no superficie:

| Cara                | Dónde                                                                        | Cómo se siente                                                      |
| ------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| **Trámite**         | Cartelera, eventos, Mis trámites, formularios, Bandeja, detalle de solicitud | Claro, sobrio, cálido; con aire de documento oficial y sello        |
| **Centro de mando** | Solo el Inicio (`/`): el tablero de cada rol                                 | Tinta profunda, retícula fina, cifras en monoespaciada, datos vivos |

Regla para elegir: si la pantalla sirve para **hacer** algo (pedir, firmar, corregir), es
cara de trámite. Si sirve para **ver cómo va** algo de un vistazo, es centro de mando. Nunca
se mezclan en una misma pantalla, y el mando no tiene formularios.

Futurista **sin caer en lo genérico**: prohibidos los degradados morados, el glassmorphism
(nada de `backdrop-blur` ni vidrio esmerilado), el neón decorativo, los fondos con manchas de
color y los íconos con brillo. Lo futurista sale de la precisión: retícula, cifras exactas,
movimiento con propósito.

## Color

- Trámite: superficie #F6F4EF · papel #FBFAF6 · tinta #141A2B · acento #C2410C · apoyo #0F766E
- Estados: aprobado #15803D · observado #B45309 · rechazado #B91C1C · en revisión: tinta al 60 %
- Centro de mando (clase `cara-mando`, que reasigna los mismos tokens): superficie #0A0F1E ·
  papel #111A30 · tinta #E8E5DC · acento #E2662F · apoyo #3FB8A6 · aprobado #5DC383 ·
  observado #E4A54F · rechazado #EF7070. Se usan las MISMAS clases (`bg-papel`,
  `text-tinta/70`...): un componente bien hecho sirve en las dos caras sin cambios.
- **vivo** #4FE3C8: solo en indicadores en vivo (ver Brillo).
- Un solo acento por pantalla, reservado para la acción principal.
- Prohibido: blue-* e indigo-* de Tailwind, degradados morados, fondo blanco puro, glassmorphism.

## Transparencias y profundidad

- Las capas se separan con **transparencia, no con desenfoque**: paneles del mando en
  `bg-papel/70` sobre la retícula, barras sticky en `bg-superficie/90`. La retícula se ve a
  través; el texto siempre queda sobre un fondo de al menos 70 % de opacidad (contraste AA).
- La profundidad del mando son capas: retícula (fondo, se desplaza más lento), paneles,
  cifras. Sin sombras difusas: bordes de 1 px (tinta al 10–12 %).

## Brillo (solo en lo vivo)

- El brillo (`shadow-vivo`, `drop-shadow` del color vivo) existe **solo** en indicadores en
  vivo: el punto "En vivo" del tablero, el semáforo rojo que late, la cuenta regresiva de un
  cierre de menos de 48 h, el paso actual de una mini línea.
- Nada estático brilla: ni títulos, ni bordes, ni botones, ni gráficos. Si dudas, no brilla.
- Lo vivo late (`animate-latido-vivo`, 1,8 s) y se detiene con prefers-reduced-motion.

## Tipografía

- Títulos: Bricolage Grotesque 600, tracking -0.01em.
- Cuerpo: Inter 15 px, interlineado 1.5.
- Cifras del mando: **JetBrains Mono** (`font-cifra`), tabular-nums, peso 500–600. El dato
  principal va entre 56 y 88 px; las cifras de las piezas, 22–32 px.
- Fechas y códigos en la cara de trámite: tabular-nums (Inter).
- Etiquetas del mando: 11–12 px, mayúsculas, tracking 0.08em, tinta al 60 %.

## Forma

- Radios: 10 px tarjetas, 8 px controles, 6 px chips.
- Bordes de 1 px visibles (tinta al 12 %) en lugar de sombras difusas.
- Espaciado denso sobre una base de 12 px. La retícula del mando es de 24 px.

## Movimiento

- motion, 150–220 ms, ease-out. Las listas entran en cascada de 30 ms por elemento.
- **Desplazamientos fluidos**: `scroll-behavior: smooth`; al cambiar de pantalla el contenido
  entra con un desplazamiento corto (8 px, 200 ms); en el mando cada pieza aparece al entrar
  en vista (`Aparece`, 12 px, una sola vez) y la retícula se desplaza más lento que el
  contenido (paralaje suave, máx. 40 px).
- Contadores: las cifras cuentan desde 0 al entrar en vista (`Contador`, 900 ms, ease-out).
- Los gráficos se dibujan al entrar: barras que crecen desde la base, líneas que se trazan.
- Con prefers-reduced-motion, nada se mueve: cifras finales, sin paralaje, sin latidos.

## Centro de mando: cómo se arma un tablero

- **Se entiende en cinco segundos**: un dato principal grande arriba (con su frase de
  contexto) y como mucho cuatro o cinco piezas más. Si una pieza necesita leyenda larga, sobra.
- Cada pieza: etiqueta corta en mayúsculas, una cifra o un gráfico, una frase que diga qué
  significa ("3 esperan hace más de su plazo"), y si aplica, un enlace a la cara de trámite.
- Gráficos en **SVG hecho a mano** (`ui/mando/`), sin librería. Ejes mínimos, valores
  escritos sobre las barras, el color nunca es lo único que distingue (siempre hay texto).
- Todo sale de consultas reales (`/api/tableros/*`). Nunca números de relleno: con pocos datos,
  cada pieza muestra su estado vacío (ilustración, frase y acción), igual que en la otra cara.
- Los datos se refrescan solos cada minuto; el indicador "En vivo" lo dice.
- Ranking: siempre entre **promociones**, nunca entre personas. La promoción propia se resalta.

## Componentes con personalidad

- TarjetaEvento: franja lateral del color de la modalidad, fecha grande en tabular-nums, sede y una marca de origen: "Verificado por dirección" o "Importado de Devpost".
- LineaTramite: pasos en vertical; cada firma muestra quién, cuándo y su comentario; el paso actual late suave; OMITIDO va en gris con su motivo.
- MiniLinea (mando): la misma cadena en horizontal, un punto por paso; el actual brilla y late.
- EstadoChip: color + icono + texto, siempre los tres.
- SelloConstancia: sello circular tipo timbre con el código de la solicitud, para APROBADA.
- EnVivo (mando): punto vivo que late + "En vivo · actualizado hace 1 min".

## Reglas que no se rompen

- Todo estado vacío tiene una ilustración sencilla, una frase y una acción.
- Esqueletos, nunca spinners.
- Objetivos táctiles de 44 px; se diseña primero a 375 px.
- Contraste AA en las dos caras; el color nunca es lo único que transmite el significado.
- Textos en español, de tú, sin jerga técnica: "Te falta adjuntar la constancia", no "Error 422".
- Iconos de lucide-react; nada de emojis como iconos.
