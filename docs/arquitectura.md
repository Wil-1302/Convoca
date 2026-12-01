# Arquitectura

## Componentes

| Componente       | Tecnologia               | Rol                                                  |
| ---------------- | ------------------------ | ---------------------------------------------------- |
| `apps/web`       | React 18, Vite, Tailwind | Interfaz para estudiantes, docentes y administracion |
| `apps/api`       | Express 5, Prisma, zod   | API REST bajo `/api`                                 |
| `apps/agregador` | Node.js                  | Importa convocatorias externas (pendiente)           |
| PostgreSQL 16    |                          | Datos del dominio                                    |
| Redis 7          |                          | Colas de trabajo (PDFs, notificaciones) y cache      |
| MinIO            | S3 compatible            | Adjuntos de solicitudes y PDFs generados             |
| nginx            |                          | Sirve la web y hace proxy de `/api` en produccion    |

## Flujo de una solicitud HTTP en la API

```
routes  ->  validar(schema zod)  ->  controller  ->  service  ->  Prisma
                                                        |
                                        throw AppError  v
                                    middleware/error.ts -> { error: { codigo, mensaje } }
```

- `*.routes.ts`: declara rutas y aplica `validar()`.
- `*.schema.ts`: esquemas zod de entrada y tipos inferidos.
- `*.controller.ts`: adapta HTTP <-> servicio; sin logica de negocio.
- `*.service.ts`: logica de negocio y unico acceso a Prisma.

## Seguridad

Orden en `app.ts`: rate limit -> `express.json` -> `contextoAuditoria` -> rutas.

| Pieza                     | Que hace                                                                                                                                       |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `middleware/rateLimit.ts` | 60 peticiones/min por IP en `/api/auth`, 300 en el resto (contadores en memoria: un solo proceso).                                             |
| `middleware/audit.ts`     | Abre el contexto de la peticion (IP; `auth.ts` agrega el usuario) que `lib/prisma.ts` pasa a los triggers de auditoria.                        |
| `middleware/auth.ts`      | `autenticar`: verifica el JWT y deja `req.usuario = { id, roles }` con los roles vigentes hoy.                                                 |
| `middleware/rbac.ts`      | `exige(...roles)` y `permite(...reglas)` con `tieneRol`, `esDuenoDe`, `esAprobadorDe`, `esDocenteDe` y `esMiembroDe`. Sin regla cumplida: 403. |

```ts
router.get(
  '/:id',
  autenticar,
  validar({ params }),
  permite(esDuenoDe(param('id')), esAprobadorDe(param('id'))),
  controller,
);
```

`esAprobadorDe` solo deja pasar a quien debe firmar el paso actual (solicitud `ENVIADA` o
`EN_REVISION`, con el rol del paso vigente). Los pasos TUTOR y DOCENTE los firma solo el
`docente_responsable_id` de la solicitud, no cualquiera con el rol; en un paso DOCENTE, ademas,
algun estudiante participante debe estar matriculado en un curso suyo. `esCreadorDe(evento)` es
el creador del evento. Ningun rol, ni ADMIN, salta las reglas: si debe pasar, se agrega
`tieneRol('ADMIN')` a la lista.

`autenticarOpcional` sirve para rutas publicas que muestran mas con sesion (`GET /api/eventos`):
sin `Authorization` sigue como anonimo, pero un token invalido o vencido responde 401.

## Tests

`make test` corre los unitarios (sin servicios) y los de integracion (`test/integracion`), que
usan una base aparte, `convoca_test`, en el PostgreSQL de `make infra`. La base se crea y se
migra sola antes de correrlos y se vacia al inicio de cada archivo.

## Estado actual

Modulos:

- `salud`: `GET /api/salud`.
- `auth`: `/api/auth/login`, `refresh`, `logout`, `yo`.
- `eventos`: listado con filtros y paginado por cursor, ficha, alta, edicion,
  verificacion/rechazo, inscripcion y equipos (ver "Eventos" mas abajo).

El modelo de datos y su semilla estan en [modelo-datos.md](modelo-datos.md).

## Eventos

| Ruta                                         | Quien                                        |
| -------------------------------------------- | -------------------------------------------- |
| `GET /api/eventos`                           | publico                                      |
| `GET /api/eventos/:id`, `/:id/equipos`       | publico si esta VERIFICADO                   |
| `POST /api/eventos`                          | cualquier autenticado                        |
| `PATCH /api/eventos/:id`                     | el creador mientras esta PENDIENTE; DIRECTOR |
| `POST /api/eventos/:id/verificar`            | DOCENTE o DIRECTOR                           |
| `POST /api/eventos/:id/rechazar`             | DOCENTE o DIRECTOR, con `motivo`             |
| `POST`/`DELETE /api/eventos/:id/inscribirse` | cualquier autenticado                        |

- Un evento nace PENDIENTE, o VERIFICADO si lo crea un PROMOTOR, DOCENTE o DIRECTOR. Los no
  verificados solo los ven su creador y DOCENTE/DIRECTOR; para el resto responden 404.
- Listado: `tipo`, `modalidad`, `gratuito` (costo nulo o 0), `etiqueta`, `requiereViaje`,
  `otorgaCertificado`, `desde` (eventos que terminan ese dia o despues), `hasta` (que empiezan ese
  dia o antes), `q` (titulo u organizador), `soloVerificados` (true por defecto). Se ordena por
  `fechaInicio` o por `inscripcionCierra` (los que no tienen cierre van al final), con el id
  como desempate. Paginado por cursor (`limite`, `cursor`, `siguienteCursor`): el cursor
  codifica (valor de orden, id) del ultimo elemento, asi que no repite ni salta elementos.
- Inscripcion: solo en eventos VERIFICADOS, antes de `inscripcionCierra` (o, si no hay cierre,
  antes de que termine el evento) y una vez por usuario. Cancelar deja la inscripcion
  CANCELADA, y volver a inscribirse la reactiva.
- Las etiquetas se guardan en minuscula y sin tildes (`src/lib/texto.ts`) y se crean si no
  existen.
- Si un DIRECTOR cambia la fecha (`fechaInicio`, `fechaFin`, `inscripcionCierra`) o el lugar
  (`sede`, `ciudad`) de un evento VERIFICADO, este vuelve a PENDIENTE y queda una fila
  `EVENTO_VUELVE_A_PENDIENTE` en auditoria con los campos cambiados.
