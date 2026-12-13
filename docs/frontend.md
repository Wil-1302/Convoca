# Frontend web

React 18 + Vite + TypeScript + Tailwind 4, en `apps/web`. El diseño sigue la skill
`.claude/skills/convoca-ui/SKILL.md` (colores, tipografia, movimiento y reglas que no se rompen).

## Inicio

`make dev` levanta PostgreSQL, Redis, MinIO, la API (:4000) y la web (`http://localhost:5173`);
Vite reenvia `/api` a la API. La semilla crea las cuentas `<rol>@convoca.test` con la
contraseña `Convoca2026!` (solo desarrollo). Para ver los tableros con vida: `make seed-demo`.

## Pantallas

| Ruta              | Quien              | Que hace                                                                                                                                           |
| ----------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/entrar`         | todos              | Inicio de sesion; vuelve a la pagina pedida (`?volver=`)                                                                                           |
| `/registro`       | sin sesion         | Crear cuenta de estudiante: correo del padron → codigo de 6 digitos → contraseña, ciclo, celular, intereses y tecnologias                          |
| `/recuperar`      | sin sesion         | «Olvidé mi contraseña» para cualquier cuenta; «Ya tengo un código» para el codigo del correo de bienvenida del personal                            |
| `/admin/padron`   | ADMIN, DIRECTOR    | Padron: contadores por año, busqueda, filtro por estado; ADMIN importa (PDF, Excel, CSV con vista previa), agrega, edita y quita; DIRECTOR solo ve |
| `/admin/usuarios` | ADMIN              | Cuentas: personal por defecto (estudiantes o todas a pedido), crear personal, agregar o quitar roles, activar y desactivar                         |
| `/`               | todos              | Inicio: el tablero (centro de mando) de su rol; ver "Inicio por rol"                                                                               |
| `/cartelera`      | todos              | Cartelera de eventos verificados e importados: busqueda, modalidad, tema y fecha (filtros en la URL)                                               |
| `/eventos/:id`    | todos              | Ficha; "Inscribirme" / cancelar y, para estudiantes, "Hacer un trámite" (los tramites que aplican a su tipo de evento)                             |
| `/eventos/nuevo`  | todos              | Publicar un evento; el de un estudiante queda PENDIENTE hasta que direccion lo verifica                                                            |
| `/tramites`       | todos              | Mis tramites con su estado y en que paso van                                                                                                       |
| `/tramites/nuevo` | todos              | Elegir el tipo; crea el borrador (o retoma el del mismo tipo y evento) y abre `/tramites/:id`                                                      |
| `/tramites/:id`   | quien la pide o va | Borrador u observada: formulario; si no, respuestas. Linea con cada firma y clases afectadas                                                       |
| `/bandeja`        | firmantes          | Lo que espera mi firma; DIRECTOR tiene ademas la pestaña "Eventos por verificar"                                                                   |
| `/bandeja/:id`    | firmantes          | Resumen, adjuntos, clases afectadas y aprobar / observar / rechazar (comentario obligatorio en las dos ultimas)                                    |
| `/ui`             | sin sesion         | Galeria: tokens, capas con su contraste, movimiento y cada componente en cada estado                                                               |

La campana de la barra muestra los avisos (se refrescan cada minuto; la bandeja tambien).

## Inicio por rol

El Inicio es el centro de mando de cada rol: un dato principal, cuatro o cinco piezas, cifras
en JetBrains Mono que cuentan al entrar y brillo solo en lo vivo. El estilo (tinta profunda,
reticula, capas translucidas, movimiento) es el de toda la app: ver la skill `convoca-ui`.

`tableroDe(roles)` (compartido) decide cual se ve; cada uno pide su endpoint y se refresca solo
cada minuto. Todo sale de consultas reales (`modulos/tableros/tableros.service.ts`); con pocos
datos, cada pieza muestra su estado vacio.

| Tablero      | Roles                      | Dato principal                     | Piezas                                                                                                 |
| ------------ | -------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `estudiante` | ESTUDIANTE                 | Eventos del semestre con permiso   | Proximos cierres (cuenta regresiva), tus tramites (mini linea), linea del semestre, insignias, ranking |
| `firmante`   | DOCENTE, TUTOR, SECRETARIA | Solicitudes que esperan tu firma   | Pendientes con semaforo, tiempo de respuesta (90 dias), decisiones de la semana, ranking               |
| `direccion`  | DIRECTOR, DECANO, ADMIN    | Estudiantes con al menos un evento | Participacion por ciclo, eventos por mes, donde se atascan, apoyo economico, ranking                   |
| `comunidad`  | el resto (PROMOTOR)        | Eventos verificados del semestre   | Proximos cierres, eventos por mes, ranking                                                             |

Definiciones:

- **Participacion**: figurar en `participantes` de una solicitud APROBADA, EN_CURSO o CERRADA ligada
  a un evento; una por estudiante y evento, en el semestre en que empieza el evento.
- **Semestre**: enero–julio es el I, agosto–diciembre el II (`semestreDe`).
- **Promocion**: los 4 primeros digitos del codigo de alumno. El ranking es entre promociones
  (parte de cada una que participo), nunca entre personas.
- **Semaforo**: con plazo, verde, ambar desde la mitad y rojo al vencer; sin plazo, ambar desde 2
  dias y rojo desde 5 (`semaforoDeEspera`).
- **Tiempo de respuesta**: desde la firma anterior (o el envio) hasta la decision; se excluyen las
  decisiones que siguen a una observacion, porque el momento del reenvio no queda en `aprobaciones`.
- **Apoyo aprobado**: `monto_aprobado` si se fijo, si no el solicitado, de las solicitudes de
  tramites con monto aprobadas o mas alla y enviadas en el semestre.
- **Insignias**: primer hackaton o concurso, primer congreso, taller o feria, y tres eventos en un
  mismo semestre (`calcularInsignias`).

Los graficos son SVG hecho a mano en `src/ui/mando/` (sin libreria).

## Formulario de un tramite

`tramites/FormularioDinamico.tsx` se arma desde `esquemaCampos` del tipo y valida con
`construirEsquemaDatos` de `@convoca/compartido`, el mismo esquema que usa la API:

- Las columnas que gobiernan el flujo (evento, docente responsable, fechas, monto) aparecen
  segun el tipo (`requiereEvento`, paso TUTOR/DOCENTE, `pideFechas`, `permiteMonto`).
- Se guarda campo por campo: los textos al salir del campo, el resto al cambiarlos, con
  `PATCH /api/solicitudes/:id` (mezcla `datos`). El valor por defecto de cada campo en
  react-hook-form es lo ultimo guardado, asi se sabe que falta guardar.
- Los archivos se suben al elegirlos (`POST /api/solicitudes/:id/adjuntos?campo=&nombre=`, cuerpo
  crudo, PDF/PNG/JPG hasta 10 MB) y se descargan con la sesion (blob).
- Si el tipo es grupal, se agregan compañeros buscandolos por nombre o codigo.
- Al enviar se valida todo, se guarda lo pendiente y se envia (o se reenvia si estaba
  OBSERVADA).

## Estructura

```
src/api/        cliente.ts (fetch, renovacion unica del token, errores tipados),
                endpoints.ts (contratos de compartido), consultas.ts (TanStack Query)
src/session/    sesion: access token en memoria; el refresh va en cookie httpOnly SameSite=Strict
src/layout/     Marco, Fondo (reticula en paralaje), Marca y Logos, Navegacion (lateral / inferior),
                Pie (datos de la EFPISC), Campana, rutas con sesion
src/assets/marca/  logos de la UNDAC y la EFPISC (originales PNG, WebP de 192 px y versiones en blanco)
src/pantallas/  una por ruta
src/tramites/   formulario dinamico, participantes, respuestas y clases afectadas
src/ui/         componentes de la skill (TarjetaEvento, LineaTramite, EstadoChip, SelloConstancia, ...)
src/ui/movimiento.ts  el movimiento con nombre y duracion (pagina, aparicion, cascada, contador, sello)
src/ui/mando/   piezas del centro de mando: Contador, EnVivo, Aparece, graficos SVG
src/pantallas/galeria/  la galeria /ui por secciones, con sus datos ficticios y la tabla de contraste
src/pantallas/inicio/  un tablero por rol
src/utils/      formato de fechas (Intl, America/Lima) y mensajes de error humanos
```

ESLint prohibe `localStorage` y `sessionStorage` en la web.

## Pruebas de punta a punta

`make e2e` recrea la base `<base>_e2e`, la migra y la siembra, levanta API (:4100) y web (:5174)
contra ella y corre Playwright (`e2e/`). Ver "Probar la v1" en el README.

Otras corridas, fuera de `make e2e`:

- `make capturas-rediseno R=r1`: capturas a 375 y 1280 px de la galeria, el login y el Inicio de
  estudiante, tutor y director (con la semilla demo) en `docs/rediseno/r1/`.
- `make rendimiento`: navegacion y scroll con la CPU 4x mas lenta; falla si el percentil 95 de
  la duracion de cuadro pasa de 34 ms (30 cuadros por segundo) en las pantallas que usan los
  estudiantes. La galeria `/ui` tiene su propio limite en el escalon siguiente, tres cuadros de
  60 Hz (50 ms, 20 cuadros por segundo; el limite es 51 porque el escalon mide 50,0): es una
  herramienta interna que junta todos los componentes en todos sus estados a la vez, algo que
  ninguna pantalla real hace, y no debe obligar a simplificar las pantallas reales.

`e2e/padron.spec.ts`: el admin importa un padron inventado (un PDF armado en la prueba y un
CSV), corrige un correo repetido y confirma; una estudiante de ese padron crea su cuenta con
el codigo y entra; el admin crea una docente y ella elige su contraseña con el codigo de
bienvenida. Los correos no salen: la API los anota en un buzon (`CORREO_BUZON`) que la prueba
lee.

`e2e/galeria.spec.ts` ademas comprueba que cada componente exportado por `ui/`, `ui/mando/`,
`layout/`, `pantallas/inicio/`, `pantallas/cuentas/`, `pantallas/padron/` y
`pantallas/usuarios/` aparezca en la galeria, y que la tabla de contraste no tenga
fallas.
