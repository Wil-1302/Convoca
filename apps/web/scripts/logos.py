#!/usr/bin/env python3
"""
Genera los logos chicos (src/assets/marca/*-64.webp y *-112.webp) desde los de 192 px.

<Logos> los ofrece con srcset: a 30 px de alto en un celular 2x el navegador baja el de 64
(unos 4 kB) en vez del de 192 (unos 20 kB). Requiere Pillow con soporte webp.

    python3 apps/web/scripts/logos.py
"""
from pathlib import Path

from PIL import Image

MARCA = Path(__file__).resolve().parents[1] / 'src' / 'assets' / 'marca'
LOGOS = ['undac', 'efpisc', 'undac-blanco', 'efpisc-blanco']
ALTOS = [64, 112]

for nombre in LOGOS:
    original = Image.open(MARCA / f'{nombre}.webp')
    for alto in ALTOS:
        ancho = round(original.width * alto / original.height)
        salida = MARCA / f'{nombre}-{alto}.webp'
        original.resize((ancho, alto), Image.Resampling.LANCZOS).save(
            salida, 'WEBP', quality=90, method=6
        )
        print(f'{salida.name}: {ancho}x{alto}, {salida.stat().st_size / 1024:.1f} kB')
