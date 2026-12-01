# Revision de los cambios sin commitear (Codex y Gemini)

Revisados el 2026-12-01 en la rama `v1`, contra `CLAUDE.md`. Todo se guardo primero tal cual en
el commit `Incorpora cambios sin revisar de Codex y Gemini`.

## Punto de partida

El ultimo commit de `main` es `754ed8a` (maquina de estados). **No existe un commit que cierre el
modulo de solicitudes**: ese modulo estaba sin commitear junto con el resto. Por las horas de
modificacion se ven dos bloques:

| Bloque | Hora (Lima)   | Que contiene                                                                |
| ------ | ------------- | --------------------------------------------------------------------------- |
| A      | 12:38 – 12:55 | API de solicitudes y tipos de tramite, migracion, semilla, compartido, docs |
| B      | 15:16 – 15:34 | Toda la web (`apps/web/src`), `docs/frontend.md`, `docs/README.md`          |

Codex se instalo en la maquina a las 15:07 (`~/.codex`), justo antes del bloque B. El bloque A
coincide en estilo con los commits anteriores y con la linea base conocida (307 tests de API), asi
que probablemente es la sesion que cerro solicitudes y no llego a commitear. Se reviso igual,
con la misma vara.

Linea base al empezar: 307 API + 50 agregador + 29 compartido en verde; typecheck en verde;
**lint en rojo** (2 errores de ESLint y 3 archivos sin formato, todos de la web).

## Barrido de reglas

| Regla                                            | Resultado                                                                      |
| ------------------------------------------------ | ------------------------------------------------------------------------------ |
| Migraciones aplicadas editadas                   | Ninguna. Solo se agrego `20261201173841_solicitudes_lider_y_correlativos`.     |
| `.env` o secretos en el repo                     | No. `.env` sigue ignorado; ningun secreto versionado.                          |
| Dependencias nuevas                              | Ninguna: ningun `package.json` cambio.                                         |
| `any`                                            | Ninguno.                                                                       |
| Prisma fuera de los services                     | No en lo nuevo (lo que hay en `middleware/` y `lib/` es anterior y permitido). |
| Modulos con mas de cuatro archivos               | No: `solicitudes` y `tipos-tramite` tienen exactamente cuatro.                 |
| `$transaction` directo                           | No en lo nuevo (solo `lib/prisma.ts`, y el agregador, que es anterior).        |
| Tabla nueva sin trigger de auditoria             | **Si**: `correlativos_solicitud`.                                              |
| UPDATE/DELETE sobre `aprobaciones` o `auditoria` | Ninguno.                                                                       |
| Respuestas fuera de `{ data }` / `{ error }`     | Ninguna: todo pasa por `responder()` y `middleware/error.ts`.                  |
| Orden 404 → 403 → 409                            | Correcto en `cargarParaEditar` y `obtenerDetalle`.                             |

## Veredicto por cambio

| Archivo / cambio                                                                        | Bloque | Veredicto            | Motivo                                                                                                                                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------- | ------ | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schema.prisma`: `RESPONSABLE` → `LIDER`                                                | A      | conservar            | Migrado con `RENAME VALUE`, que conserva los datos.                                                                                                                                                                                                                                                     |
| `schema.prisma` + migracion: `correlativos_solicitud`                                   | A      | corregir             | Bien resuelto (INSERT … ON CONFLICT … RETURNING), pero sin trigger de auditoria y con el test de auditoria excluyendola a mano. Se agrega el trigger en `20261201210728_auditoria_correlativos` y se quita la excepcion.                                                                                |
| `modulos/tipos-tramite/*`                                                               | A      | conservar            | Cuatro archivos, zod en la ruta, Prisma solo en el service.                                                                                                                                                                                                                                             |
| `modulos/solicitudes/*`                                                                 | A      | conservar            | Cumple las reglas; buenos permisos (404 → 403 → 409) y codigo correlativo atomico.                                                                                                                                                                                                                      |
| `solicitudes`: PATCH reemplaza `datos` entero                                           | A      | corregir             | El plan de la v1 pide guardar el borrador campo por campo. Se cambia a merge en la Fase 1 (es comportamiento nuevo, no rescate).                                                                                                                                                                        |
| `solicitudes`: no hay endpoint de envio                                                 | A      | completar            | `contextoDeEnvio()` existe pero nadie lo expone; se agrega en la Fase 1.                                                                                                                                                                                                                                |
| `compartido/tramites.ts`: `construirEsquemaDatos`, `booleano`, `parcial`, claves unicas | A      | conservar            | Un solo esquema para API y web; mensajes en espanol.                                                                                                                                                                                                                                                    |
| `compartido/solicitudes.ts` y su test                                                   | A      | conservar            | Contratos de entrada y salida compartidos, sin Prisma ni Node.                                                                                                                                                                                                                                          |
| `maquina-estados.ts`: usa `construirEsquemaDatos`                                       | A      | conservar            | Solo el renombre.                                                                                                                                                                                                                                                                                       |
| `auth.service.ts`: `rolesVigentesDe`                                                    | A      | conservar            | Extrae una consulta existente; sin cambio de comportamiento.                                                                                                                                                                                                                                            |
| `seed.ts` + `test/integracion/semilla.test.ts` + regla en CLAUDE.md                     | A      | conservar            | La semilla corre limpia sobre una base nueva y es idempotente (verificado).                                                                                                                                                                                                                             |
| `rbac.test.ts`, `auditoria.test.ts`                                                     | A      | conservar / corregir | El renombre se conserva; la excepcion de `correlativos_solicitud` se quita.                                                                                                                                                                                                                             |
| `docs/arquitectura.md`, `docs/modelo-datos.md`                                          | A      | corregir             | Al dia, salvo la frase "sin trigger de auditoria" de `correlativos_solicitud`.                                                                                                                                                                                                                          |
| `web/src/services/api.ts`                                                               | B      | conservar            | Cliente bien hecho: token en memoria, una sola renovacion concurrente, errores tipados desde `{ error }`. Se reaprovecha en la Fase 2.                                                                                                                                                                  |
| `web/src/session/*`                                                                     | B      | conservar            | Sesion correcta; se adapta a TanStack Query en la Fase 2.                                                                                                                                                                                                                                               |
| `web/src/utils/formato.ts`, `types/index.ts`                                            | B      | conservar            | `Intl` con America/Lima; los tipos se reexportan de compartido sin duplicarlos.                                                                                                                                                                                                                         |
| `web/src/utils/errores.ts`                                                              | B      | corregir             | Bien encaminado; algunos mensajes dicen "API" o "recurso" (jerga). Se rehace en la Fase 2.                                                                                                                                                                                                              |
| `web/src/pages/App.tsx` (1163 lineas)                                                   | B      | revertir             | Todas las pantallas en un archivo, enrutado a mano con `window.location` (cada clic recarga la pagina), con IDs numericos a mano para eventos y docentes, y sin los componentes de la skill. Tenia 2 errores de ESLint (corregidos para dejar la linea base en verde). Se reemplaza en las Fases 2 y 3. |
| `web/src/index.css` (982 lineas)                                                        | B      | revertir             | CSS a mano con una paleta propia (azul petroleo y dorado) que no es la de `convoca-ui`; Tailwind importado pero sin usar. Se reemplaza por tokens de Tailwind en la Fase 2.                                                                                                                             |
| `web/src/layouts/Marco.tsx`, `components/Feedback.tsx`                                  | B      | revertir             | Sin navegacion inferior en movil; "Cargando informacion…" en texto en vez de esqueletos; un glifo `◇` como ilustracion de vacio. Se reemplazan en la Fase 2.                                                                                                                                            |
| `docs/frontend.md`, `docs/README.md`                                                    | B      | corregir             | Describe pantallas que se reemplazan; se reescribe al cerrar la Fase 3.                                                                                                                                                                                                                                 |

Las piezas marcadas "revertir" siguen en el arbol durante la Fase 1 para no dejar la web en
blanco; se borran cuando la Fase 2 las reemplaza.
