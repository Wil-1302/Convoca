# Arquitectura

## Componentes

| Componente       | Tecnologia               | Rol                                                  |
| ---------------- | ------------------------ | ---------------------------------------------------- |
| `apps/web`       | React 18, Vite, Tailwind | Interfaz para estudiantes, docentes y administracion |
| `apps/api`       | Express 5, Prisma, zod   | API REST bajo `/api`                                 |
| `apps/agregador` | Node.js, Prisma          | Importa convocatorias externas (ver "Agregador")     |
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
`EN_REVISION`). Los pasos TUTOR y DOCENTE los firma solo el `docente_responsable_id` de la
solicitud, con rol DOCENTE o TUTOR vigente (cualquiera de los dos, sea cual sea el paso). No se
exige que los participantes sean sus alumnos: en una visita tecnica el responsable lleva
estudiantes de otros cursos. La excepcion sera la justificacion de inasistencia, donde el docente
saldra del curso de la clase perdida. Los demas pasos los firma quien tenga vigente el rol del
paso. `esCreadorDe(evento)` es
el creador del evento. Ningun rol, ni ADMIN, salta las reglas: si debe pasar, se agrega
`tieneRol('ADMIN')` a la lista.

`autenticarOpcional` sirve para rutas publicas que muestran mas con sesion (`GET /api/eventos`):
sin `Authorization` sigue como anonimo, pero un token invalido o vencido responde 401.

## Codigo compartido

`packages/compartido` (`@convoca/compartido`) reune lo que api, agregador y web usan por igual:
enums del dominio (re-exportados del cliente que Prisma genera ahi, asi la unica fuente es
`schema.prisma`), tipos de respuesta (`RespuestaExito`, `EventoResumen<TFecha>`…), esquemas zod
de entrada (login, eventos, formularios de tramite con `validadorDeDatos`) y funciones puras
(`normalizarEtiqueta`, `avisoCambioLogistica`). Los tipos de salida reciben el tipo de fecha:
`string` para lo que llega por JSON a la web, `Date` dentro de la API.

El paquete exporta su fuente bajo la condicion `convoca-fuente` (la usan tsx, vitest, vite y
el typecheck) y su `dist/` compilado en otro caso: `npm run build` de la API lo compila antes
(`prebuild`) y en produccion `node dist/...` lo toma de ahi.

## Maquina de estados de una solicitud

`apps/api/src/dominio/solicitudes/maquina-estados.ts` es un modulo puro: sin Prisma, sin red y
sin reloj propio. `transicion(situacion, accion, contexto)` recibe la situacion
`{ estado, pasoActual, firmas }`, devuelve la siguiente o lanza un `AppError` con un codigo
especifico. El servicio de solicitudes persistira el resultado.

```
BORRADOR    --enviar-->    ENVIADA
ENVIADA     --aprobar-->   EN_REVISION (quedan niveles) | APROBADA (era el unico)
EN_REVISION --aprobar-->   EN_REVISION (quedan niveles) | APROBADA (era el ultimo)
ENVIADA, EN_REVISION --observar--> OBSERVADA
OBSERVADA   --reenviar-->  ENVIADA (sin firmas) | EN_REVISION (con firmas), al nivel que observo
ENVIADA, EN_REVISION --rechazar--> RECHAZADA (terminal)
APROBADA    --iniciar-->   EN_CURSO (si ya llego fechaInicio)
EN_CURSO    --cerrar-->    CERRADA (terminal, con reporte)
```

- `pasoActual` es el nivel pendiente de firma (en OBSERVADA, el que observo) y `firmas` son
  los niveles que ya aprobaron. Reenviar conserva las firmas y vuelve al nivel que observo.
- Los niveles no obligatorios de la cadena no se esperan.
- Al enviar se exige: datos validos contra `esquemaCampos`; docente responsable con rol DOCENTE
  o TUTOR vigente si la cadena tiene esos pasos; al menos un participante si el tramite es
  grupal; monto si `permiteMonto` y se pidio apoyo.
- Observar y rechazar exigen comentario.
- Codigos: `TRANSICION_INVALIDA` y `ESTADO_TERMINAL` (409); `DATOS_INVALIDOS`,
  `DOCENTE_RESPONSABLE_REQUERIDO`, `DOCENTE_RESPONSABLE_SIN_ROL`, `PARTICIPANTES_REQUERIDOS`,
  `MONTO_REQUERIDO`, `COMENTARIO_REQUERIDO` (400); `CADENA_VACIA`, `ANTES_DE_INICIO`,
  `REPORTE_PENDIENTE`, `ESTADO_INCONSISTENTE` (409).
- Quien puede ejecutar cada accion no lo decide la maquina sino `middleware/rbac.ts`.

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
- `tipos-tramite`: catalogo de tramites activos con su formulario y su cadena.
- `solicitudes`: crear, editar, borrar, listar las propias y gestionar participantes, todo en
  BORRADOR (ver "Solicitudes" mas abajo). Enviar y aprobar llegan en la siguiente etapa.

Ademas, `apps/agregador` importa convocatorias externas (ver "Agregador").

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
  antes de que empiece el evento) y una vez por usuario. Cancelar deja la inscripcion
  CANCELADA, y volver a inscribirse la reactiva.
- Las etiquetas se guardan en minuscula y sin tildes (`src/lib/texto.ts`) y se crean si no
  existen.
- Solo DIRECTOR edita un evento VERIFICADO, y el evento sigue VERIFICADO. Si cambia la fecha
  (`fechaInicio`, `fechaFin`, `inscripcionCierra`) o el lugar (`sede`, `ciudad`), queda una
  fila `EVENTO_CAMBIO_LOGISTICA` en auditoria y se encola un aviso por cada inscrito (una fila
  en `notificaciones`, canal APP, con `enviada_en` nulo; la entregara el modulo de
  notificaciones). El agregador hace lo mismo si la fuente cambia las fechas de un evento
  VERIFICADO con inscritos; ambos usan `avisoCambioLogistica` de `@convoca/compartido`.
- Todo PATCH marca `editado_a_mano_en`: desde ese momento el agregador no vuelve a tocar el
  evento.

## Solicitudes

| Ruta                                                   | Que hace                                                    |
| ------------------------------------------------------ | ----------------------------------------------------------- |
| `GET /api/tipos-tramite`, `/api/tipos-tramite/:codigo` | catalogo activo con `esquemaCampos` y pasos                 |
| `POST /api/solicitudes`                                | crea en BORRADOR                                            |
| `GET /api/solicitudes/mias`                            | las propias y donde participa; `estado`, `tipo`, cursor     |
| `GET /api/solicitudes/:id`                             | detalle con tipo, evento, participantes, firmas, documentos |
| `PATCH /api/solicitudes/:id`                           | solo en BORRADOR u OBSERVADA                                |
| `DELETE /api/solicitudes/:id`                          | solo en BORRADOR                                            |
| `POST`/`DELETE /api/solicitudes/:id/participantes`     | agregar o quitar integrantes y docentes acompanantes        |

- **Formulario dinamico**: `construirEsquemaDatos(esquemaCampos)` (en `@convoca/compartido`)
  arma en tiempo de ejecucion el esquema zod de `datos`. Soporta texto, numero, fecha,
  seleccion, booleano y archivo (id de un documento de la misma solicitud), con obligatorio y
  opciones; las claves desconocidas se rechazan. La web valida con el mismo esquema. En
  BORRADOR se usa en modo `parcial` (nada es obligatorio, pero los tipos se revisan); al enviar,
  completo.
- **Codigo** `TIPO-ANIO-000001`, correlativo por tipo y anio (de Lima). Sale de
  `correlativos_solicitud` con `INSERT ... ON CONFLICT DO UPDATE ... RETURNING`, que bloquea la
  fila del contador: dos creaciones simultaneas nunca repiten numero y un numero no se reusa
  aunque se borre la solicitud.
- Si el tipo `requiereEvento`, `eventoId` es obligatorio; un evento vinculado debe estar
  VERIFICADO. Si `permiteMonto`, el monto es opcional y, si viene, mayor que cero; si no lo
  permite, se rechaza. Un docente responsable debe tener rol DOCENTE o TUTOR vigente.
- El solicitante entra siempre como participante `LIDER` (tambien en tramites individuales,
  que no admiten mas participantes) y no puede quitarse. Un integrante debe ser estudiante y un
  docente acompanante, DOCENTE o TUTOR; nadie figura dos veces.
- Permisos: el detalle lo ven el solicitante, los participantes, quien debe firmar el paso
  actual y DIRECTOR; para el resto, 404. Editar, borrar y gestionar participantes es solo del
  solicitante (403 si la ve pero no es suya) y solo en BORRADOR u OBSERVADA (409
  `ESTADO_NO_EDITABLE`). Estos permisos los decide el servicio y no `rbac.ts`, porque deben
  responder 404 y no 403.

## Agregador

`apps/agregador` llena la cartelera con convocatorias externas.

```
src/fuentes/<codigo>.ts   una fuente por archivo: codigo, nombre, obtener() -> EventoCrudo[]
src/fuentes/index.ts      registro de fuentes por codigo
src/normalizar.ts         EventoCrudo -> fila de eventos (mismas reglas que la API)
src/guardar.ts            alta o actualizacion idempotente de un evento
src/corrida.ts            corre las fuentes activas y arma el resumen
src/http.ts, robots.ts    cliente HTTP: User-Agent con contacto, robots.txt, pausas
src/index.ts              linea de comandos
```

```
npm run agregador                              todas las fuentes activas
npm run agregador -- --fuente=devpost          solo una
npm run agregador -- --dry-run                 muestra lo que haria, sin escribir
make agregador ARGS="--dry-run"                lo mismo
docker compose run --rm agregador              en contenedor (perfil "tareas"; para el cron)
```

(El `--` es necesario: sin el, npm se queda con `--dry-run` como bandera propia).

- Una fuente corre solo si tiene fila en `fuentes_externas` con `activa = true`; `config`
  (JSON) se le pasa a su fabrica.
- La clave es (`fuente_id`, `fuente_externa_ref`): una corrida nunca duplica. Si el evento ya
  existe y el contenido de origen cambio (`fuente_hash`), actualiza solo fechas, cierre y
  descripcion; si cambian fechas de un evento VERIFICADO con inscritos, deja la fila en
  auditoria (como accion del sistema) y un aviso por inscrito. No toca lo que creo una persona (`creado_por_id`) ni lo que se edito por la
  API (`editado_a_mano_en`).
- Con `auto_verificar` (lo decide un ADMIN, solo para fuentes confiables) los eventos nacen
  VERIFICADO; si no, PENDIENTE.
- Si una fuente falla entera, su error queda en `ultimo_error` y se sigue con las demas. Un
  evento que no se puede normalizar cuenta como error y no frena a los otros. Se sale con
  codigo 1 si alguna fuente fallo, para que el cron lo note.
- Cada peticion lleva `User-Agent: ConvocaAgregador/0.1 (+mailto:<contacto>)`, con el contacto
  que el ADMIN guarda en `/admin/correo` (sin contacto, sin el `+mailto`). Se
  respeta el robots.txt de cada sitio (si no responde, no se pide nada) y hay al menos 2 s entre
  peticiones a un mismo sitio, o mas si el sitio pide un `Crawl-delay` mayor.
- Los tests usan respuestas guardadas en `test/fixtures` y la base `convoca_agregador_test`;
  nunca tocan la red.

Primera fuente: **Devpost** (`devpost`). Usa el JSON de su buscador (`/api/hackathons`, que no
esta documentado; su robots.txt lo permite). Importa los hackatones en linea, los hibridos y los
presenciales en Peru, y omite los que son solo por invitacion. Sus temas se traducen a etiquetas
en espanol y los que no aportan se omiten.
