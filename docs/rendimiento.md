# Rendimiento en un celular barato

El estudiante tipo abre Convoca en un Android de gama baja con datos móviles. Esta página dice
cómo se mide, cuánto tarda hoy, qué se hizo para llegar ahí y por qué el presupuesto es ese.

## Perfil de prueba

| Qué      | Valor                                                               |
| -------- | ------------------------------------------------------------------- |
| Pantalla | 360 × 780 px, densidad 2 (no 375: el Android barato es más angosto) |
| CPU      | 6 veces más lenta (`Emulation.setCPUThrottlingRate`)                |
| Red      | «3G lenta» de Chrome: 2 s de latencia, 50 kB/s de bajada y subida   |
| Servidor | el build de producción, comprimido con gzip como en nginx           |

`e2e/servidor-estatico.ts` sirve `apps/web/dist` igual que nginx (gzip, `/assets/` en caché
para siempre, `index.html` sin caché) y pasa `/api` a la API de las pruebas.

- `make rendimiento` mide la primera carga (`e2e/carga.spec.ts`) y falla si se pasa del
  presupuesto. Deja el detalle en `e2e/resultados/carga.json` (no versionado).
- `make celular` corre con ese perfil el guion v1 entero y el registro con código del padrón
  (unos 8 minutos): todo funciona, solo más lento.

## Cifras (diciembre de 2026)

| Medida                                 | Antes  | Ahora  | Presupuesto |
| -------------------------------------- | ------ | ------ | ----------- |
| JS inicial de /entrar (gzip)           | 289 kB | 152 kB | 160 kB      |
| /entrar: primer pintado                | 11,1 s | 7,8 s  | 8,5 s       |
| /entrar: lista para escribir           | 11,7 s | 8,4 s  | 9,2 s       |
| /cartelera con sesión: primera tarjeta | 21,3 s | 15,6 s | 17 s        |
| /cartelera de nuevo (con caché)        | —      | 7,0 s  | —           |
| Fuentes                                | 128 kB | 83 kB  | —           |
| Logos en /cartelera                    | 61 kB  | 21 kB  | —           |

«Lista» es cuando se puede usar: en /entrar, el formulario a la vista; en /cartelera, la
primera tarjeta de evento dibujada.

### Por qué esos números y no menos

Con 2 s de latencia, cada viaje a la red cuesta 2 s antes de que llegue el primer byte:

- **/entrar** = HTML (2 s) + el JS principal (2 s de espera + 152 kB a 50 kB/s ≈ 3 s) + la
  CPU lenta ejecutándolo. El piso está cerca de 7 s; lo que queda es el propio React.
- **/cartelera con sesión** son tres esperas en cadena que no se pueden juntar: el JS (5 s),
  después la pantalla y la sesión en paralelo (2–5 s) y recién con la sesión los eventos
  (2 s más). Antes eran cuatro: la renovación de sesión ahora trae el perfil, y ya no se pide
  `/auth/yo` aparte.
- Con caché (la segunda vez) solo quedan las peticiones a la API: unos 7 s.

El presupuesto es lo medido más un margen de ~10 % para el ruido de la máquina. Si un cambio
lo pasa, hay que mirarlo antes de subirle el número.

## Qué se hizo

1. **Una pantalla, un pedazo de JS** (`src/rutas.ts`). En el paquete principal solo van el
   login, el marco y la sesión. La pantalla con que se abre la app se pide al arrancar, en
   paralelo con la sesión.
2. **El movimiento, en diferido** (`LazyMotion` + `m.`). Las animaciones básicas van en el
   paquete principal (sin ellas, lo que entra con `initial` quedaría invisible hasta que
   llegaran); las de layout (el indicador de la navegación) llegan aparte.
3. **El login sin librerías de formularios**: un `<form>` nativo. zod y react-hook-form (unos
   50 kB) llegan recién con la primera pantalla que los usa.
4. **Fuentes recortadas** (`apps/web/scripts/fuentes.py`): solo los caracteres del castellano,
   los pesos 400 a 600 que usa la interfaz y las cifras tabulares. Las tres familias se
   quedan; ninguna parte de la identidad se quitó.
5. **Logos al tamaño justo**: 64, 112 y 192 px con `srcset`; los del pie se piden al
   acercarse (`loading="lazy"`).
6. **Renovar la sesión trae el perfil**: una petición en cadena menos al abrir.

Lo que se probó y no sirvió: repartir el código común por pantalla (`entriesAware` de
rolldown) ahorraba ~15 kB a cambio de cinco archivos más; con 2 s por petición no compensa.

## Si algo se pone lento

- Mide primero (`make rendimiento`) y mira la cascada en `e2e/resultados/carga.json`.
- Una dependencia nueva en la web: a 50 kB/s, cada 50 kB comprimidos son un segundo.
- Una petición más en cadena al abrir una pantalla son 2 s; en paralelo, casi nada.
