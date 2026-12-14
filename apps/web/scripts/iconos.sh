#!/usr/bin/env bash
# Genera los iconos de Convoca (public/) desde la marca (scripts/iconos/*.svg) con rsvg-convert.
#   marca.svg  el sello con el visto cian sobre tinta, con esquinas: favicon e iconos "any".
#   lleno.svg  la misma marca a sangre y achicada al 72 %: dentro de la zona segura de los
#              iconos "maskable" (Android recorta en circulo o gota) y del apple-touch-icon
#              (iOS pone sus propias esquinas).
#
#   bash apps/web/scripts/iconos.sh
set -euo pipefail
aqui="$(cd "$(dirname "$0")" && pwd)"
publico="$aqui/../public"
cp "$aqui/iconos/marca.svg" "$publico/favicon.svg"
rsvg-convert -w 32 -h 32 "$aqui/iconos/marca.svg" -o "$publico/favicon-32.png"
rsvg-convert -w 192 -h 192 "$aqui/iconos/marca.svg" -o "$publico/icono-192.png"
rsvg-convert -w 512 -h 512 "$aqui/iconos/marca.svg" -o "$publico/icono-512.png"
rsvg-convert -w 512 -h 512 "$aqui/iconos/lleno.svg" -o "$publico/icono-maskable-512.png"
rsvg-convert -w 180 -h 180 "$aqui/iconos/lleno.svg" -o "$publico/apple-touch-icon.png"
ls -l "$publico"/favicon* "$publico"/icono-* "$publico/apple-touch-icon.png" | awk '{print $5, $9}'
