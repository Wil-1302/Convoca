#!/usr/bin/env python3
"""
Genera las fuentes de Convoca (src/assets/fuentes/) desde los originales de fontsource.

Para un celular barato con datos moviles, cada familia se deja con lo justo:
  - Solo los caracteres que escribe la interfaz en castellano: el ASCII, el latin-1 (tildes,
    ñ, ü, ¿ ¡, «», °, ·) y la puntuacion tipografica (rayas, comillas, puntos suspensivos,
    flechas, el euro). Un caracter fuera de eso (un nombre con ã) usa la fuente del sistema.
  - El eje de peso recortado a 400-600, los unicos que usa la interfaz (normal, medium y
    semibold; los titulos van en 600).
  - Las funciones tipograficas por defecto mas las cifras tabulares (tnum: tabular-nums).

De 128 kB a 84 kB las tres, sin cambiar el dibujo. Requiere fontTools (pip install fonttools).

    python3 apps/web/scripts/fuentes.py
"""
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

RAIZ = Path(__file__).resolve().parents[3]
ORIGEN = RAIZ / 'node_modules' / '@fontsource-variable'
DESTINO = Path(__file__).resolve().parents[1] / 'src' / 'assets' / 'fuentes'

CARACTERES = (
    list(range(0x20, 0x7F))  # ASCII
    + list(range(0xA0, 0x100))  # latin-1: tildes, ñ, ü, ¿ ¡ « » ° ·
    + [0x2009, 0x2011, 0x202F]  # espacios finos y guion que no corta
    + [0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026]  # – — ‘ ’ “ ” • …
    + [0x20AC, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2212]  # € ™ ← ↑ → ↓ −
)
FUNCIONES = ['kern', 'liga', 'calt', 'ccmp', 'locl', 'mark', 'mkmk', 'rlig', 'rvrn', 'tnum']
PESO = (400, 600)

FAMILIAS = {
    'inter.woff2': 'inter/files/inter-latin-wght-normal.woff2',
    'bricolage-grotesque.woff2': 'bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2',
    'jetbrains-mono.woff2': 'jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2',
}


def generar(nombre: str, origen: str) -> None:
    fuente = TTFont(ORIGEN / origen, lazy=False)
    opciones = subset.Options()
    opciones.flavor = 'woff2'
    opciones.layout_features = FUNCIONES
    opciones.name_IDs = ['*']  # se conservan el nombre y la licencia (OFL)
    opciones.notdef_outline = True
    recorte = subset.Subsetter(opciones)
    recorte.populate(unicodes=CARACTERES)
    recorte.subset(fuente)
    fuente = instancer.instantiateVariableFont(fuente, {'wght': PESO})
    fuente.flavor = 'woff2'
    salida = DESTINO / nombre
    fuente.save(salida)
    antes = (ORIGEN / origen).stat().st_size
    print(f'{nombre}: {antes / 1024:.1f} kB -> {salida.stat().st_size / 1024:.1f} kB')


if __name__ == '__main__':
    DESTINO.mkdir(parents=True, exist_ok=True)
    for nombre, origen in FAMILIAS.items():
        generar(nombre, origen)
