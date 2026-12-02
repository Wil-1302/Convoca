# Frontend web

React 18 + Vite + TypeScript + Tailwind 4, en `apps/web`. El diseño sigue la skill
`.claude/skills/convoca-ui/SKILL.md` (colores, tipografia, movimiento y reglas que no se rompen).

## Inicio

`make dev` levanta PostgreSQL, Redis, MinIO, la API (:4000) y la web (`http://localhost:5173`);
Vite reenvia `/api` a la API. La semilla crea las cuentas `<rol>@convoca.test` con la
contraseña `Convoca2026!` (solo desarrollo).

## Pantallas

| Ruta              | Quien              | Que hace                                                                                                               |
| ----------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `/entrar`         | todos              | Inicio de sesion; vuelve a la pagina pedida (`?volver=`)                                                               |
| `/`               | todos              | Cartelera de eventos verificados e importados: busqueda, modalidad, tema y fecha (filtros en la URL)                   |
| `/eventos/:id`    | todos              | Ficha; "Inscribirme" / cancelar y, para estudiantes, "Hacer un trámite" (los tramites que aplican a su tipo de evento) |
| `/eventos/nuevo`  | todos              | Publicar un evento; el de un estudiante queda PENDIENTE hasta que direccion lo verifica                                |
| `/tramites`       | todos              | Mis tramites con su estado y en que paso van                                                                           |
| `/tramites/nuevo` | todos              | Elegir el tipo; crea el borrador (o retoma el del mismo tipo y evento) y abre `/tramites/:id`                          |
| `/tramites/:id`   | quien la pide o va | Borrador u observada: formulario; si no, respuestas. Linea con cada firma y clases afectadas                           |
| `/bandeja`        | firmantes          | Lo que espera mi firma; DIRECTOR tiene ademas la pestaña "Eventos por verificar"                                       |
| `/bandeja/:id`    | firmantes          | Resumen, adjuntos, clases afectadas y aprobar / observar / rechazar (comentario obligatorio en las dos ultimas)        |
| `/ui`             | sin sesion         | Galeria de componentes en todos sus estados                                                                            |

La campana de la barra muestra los avisos (se refrescan cada minuto; la bandeja tambien).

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
src/utils/      formato de fechas (Intl, America/Lima) y mensajes de error humanos
```

ESLint prohibe `localStorage` y `sessionStorage` en la web.

## Pruebas de punta a punta

`make e2e` recrea la base `<base>_e2e`, la migra y la siembra, levanta API (:4100) y web (:5174)
contra ella y corre Playwright (`e2e/`). Ver "Probar la v1" en el README.
