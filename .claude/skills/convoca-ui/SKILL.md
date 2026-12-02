---
name: convoca-ui
description: Sistema visual de Convoca. Léela antes de crear o modificar cualquier pantalla o componente de apps/web.
---

# Convoca UI

Convoca lleva trámites institucionales: tiene que sentirse sobria, cálida y confiable, con algo de documento oficial. No es una landing de startup.

## Color

- superficie #F6F4EF · tinta #141A2B · acento #C2410C · apoyo #0F766E
- estados: aprobado #15803D · observado #B45309 · rechazado #B91C1C · en revisión: tinta al 60 %
- Un solo acento por pantalla, reservado para la acción principal.
- Prohibido: blue-* e indigo-* de Tailwind, degradados morados, fondo blanco puro y glassmorphism.

## Tipografía

- Títulos: Bricolage Grotesque 600, tracking -0.01em.
- Cuerpo: Inter 15 px, interlineado 1.5.
- Fechas, códigos y cifras: tabular-nums.

## Forma

- Radios: 10 px tarjetas, 8 px controles, 6 px chips.
- Bordes de 1 px visibles (tinta al 12 %) en lugar de sombras difusas.
- Espaciado denso sobre una base de 12 px.

## Movimiento

- motion, 150–220 ms, ease-out. Las listas entran en cascada de 30 ms por elemento.
- Con prefers-reduced-motion, nada se mueve.

## Componentes con personalidad

- TarjetaEvento: franja lateral del color de la modalidad, fecha grande en tabular-nums, sede y una marca de origen: "Verificado por dirección" o "Importado de Devpost".
- LineaTramite: pasos en vertical; cada firma muestra quién, cuándo y su comentario; el paso actual late suave; OMITIDO va en gris con su motivo.
- EstadoChip: color + icono + texto, siempre los tres.
- SelloConstancia: sello circular tipo timbre con el código de la solicitud, para APROBADA.

## Reglas que no se rompen

- Todo estado vacío tiene una ilustración sencilla, una frase y una acción.
- Esqueletos, nunca spinners.
- Objetivos táctiles de 44 px; se diseña primero a 375 px.
- Contraste AA; el color nunca es lo único que transmite el significado.
- Textos en español, de tú, sin jerga técnica: "Te falta adjuntar la constancia", no "Error 422".
- Iconos de lucide-react; nada de emojis como iconos.
