# Frontend web

React 18 + Vite + TypeScript + Tailwind 4, en `apps/web`. El diseño sigue la skill
`.claude/skills/convoca-ui/SKILL.md` (colores, tipografia, movimiento y reglas que no se rompen).

## Inicio

`make dev` levanta PostgreSQL, Redis, MinIO, la API (:4000) y la web (`http://localhost:5173`);
Vite reenvia `/api` a la API. La semilla crea las cuentas `<rol>@convoca.test` con la
contraseña `Convoca2026!` (solo desarrollo). Para ver los tableros con vida: `make seed-demo`.

## Pantallas

| Ruta              | Quien              | Que hace                                                                                                               |
| ----------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `/entrar`         | todos              | Inicio de sesion; vuelve a la pagina pedida (`?volver=`)                                                               |
| `/`               | todos              | Inicio: el tablero (centro de mando) de su rol; ver "Inicio por rol"                                                   |
| `/cartelera`      | todos              | Cartelera de eventos verificados e importados: busqueda, modalidad, tema y fecha (filtros en la URL)                   |
| `/eventos/:id`    | todos              | Ficha; "Inscribirme" / cancelar y, para estudiantes, "Hacer un trámite" (los tramites que aplican a su tipo de evento) |
| `/eventos/nuevo`  | todos              | Publicar un evento; el de un estudiante queda PENDIENTE hasta que direccion lo verifica                                |
| `/tramites`       | todos              | Mis tramites con su estado y en que paso van                                                                           |
| `/tramites/nuevo` | todos              | Elegir el tipo; crea el borrador (o retoma el del mismo tipo y evento) y abre `/tramites/:id`                          |
| `/tramites/:id`   | quien la pide o va | Borrador u observada: formulario; si no, respuestas. Linea con cada firma y clases afectadas                           |
| `/bandeja`        | firmantes          | Lo que espera mi firma; DIRECTOR tiene ademas la pestaña "Eventos por verificar"                                       |
| `/bandeja/:id`    | firmantes          | Resumen, adjuntos, clases afectadas y aprobar / observar / rechazar (comentario obligatorio en las dos ultimas)        |
| `/ui`             | sin sesion         | Galeria de componentes en todos sus estados                                                                            |

La campana de la barra muestra los avisos (se refrescan cada minuto; la bandeja tambien).

## Inicio por rol

El Inicio es la cara "centro de mando" de Convoca (ver la skill `convoca-ui`): superficie de
tinta profunda, reticula fina, cifras en JetBrains Mono, contadores que se animan al entrar y
brillo solo en lo vivo. El Marco le pone la clase `cara-mando`, que reasigna los mismos tokens de
color; el resto de pantallas siguen siendo la cara de tramite, clara.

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
src/layout/     Marco (barra, navegacion lateral / inferior), Campana, rutas con sesion
src/pantallas/  una por ruta
src/tramites/   formulario dinamico, participantes, respuestas y clases afectadas
src/ui/         componentes de la skill (TarjetaEvento, LineaTramite, EstadoChip, SelloConstancia, ...)
src/ui/mando/   piezas del centro de mando: Contador, EnVivo, Aparece, Reticula, graficos SVG
src/pantallas/inicio/  un tablero por rol
src/utils/      formato de fechas (Intl, America/Lima) y mensajes de error humanos
```

ESLint prohibe `localStorage` y `sessionStorage` en la web.

## Pruebas de punta a punta

`make e2e` recrea la base `<base>_e2e`, la migra y la siembra, levanta API (:4100) y web (:5174)
contra ella y corre Playwright (`e2e/`). Ver "Probar la v1" en el README.
