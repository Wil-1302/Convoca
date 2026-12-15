# Modelo de datos

Fuente de verdad: [`apps/api/prisma/schema.prisma`](../apps/api/prisma/schema.prisma).
Este documento explica qué guarda cada tabla y por qué el modelo tiene la forma que tiene.

## Convenciones

- Modelos de Prisma en PascalCase singular (`Solicitud`); tablas y columnas en
  snake_case (`solicitudes.solicitante_id`), para que el SQL escrito a mano no necesite comillas.
- Claves primarias enteras autoincrementales. Lo que se muestra al público usa un código
  legible y único (`solicitudes.codigo`, `constancias.codigo_verificacion`).
- Los montos son `DECIMAL`, nunca coma flotante.
- Las columnas `TIME` (`horarios`, `clases_afectadas`) guardan la hora local de Lima sin zona
  horaria; los `TIMESTAMP` se guardan en UTC.
- Los usuarios no se borran, se desactivan (`activo = false`). Por eso casi todas las claves
  foráneas hacia `usuarios` son `RESTRICT`.
- Las migraciones se generan con `make migrate NAME=descripcion`. Una migración ya aplicada no se
  edita; si hace falta SQL propio (triggers, funciones), se crea una migración nueva con
  `--create-only` (`make migrate NAME=descripcion CREATE_ONLY=1`) y se escribe ahí.

## Tablas

### Personas y académico

| Tabla                  | Qué guarda                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `usuarios`             | Toda persona del sistema. `codigo_alumno` solo para estudiantes (no lo llena el registro). Un estudiante agrega `ciclo`, `telefono` (opcional), `intereses` y `tecnologias` al crear su cuenta. Contraseña con scrypt (`src/lib/password.ts`). `debe_cambiar_contrasena`: la contraseña la asignó el admin y la cuenta solo puede cambiarla hasta hacerlo. `pendiente_aprobacion`: la pidió alguien del padrón sin correo configurado y espera al ADMIN; mientras tanto está inactiva (CHECK `usuarios_pendiente_inactiva`). |
| `roles_usuario`        | Roles con vigencia (`vigente_desde`, `vigente_hasta`). Una persona puede ser docente y además director durante un periodo; al terminar se cierra la vigencia y no se borra.                                                                                                                                                                                                                                                                                                                                                  |
| `padron_estudiantes`   | Quien puede crear su cuenta: un estudiante o un docente (`tipo`; el docente nace con DOCENTE y TUTOR y no tiene año de ingreso, CHECK `padron_anio_segun_tipo`). Apellido paterno, apellido materno (puede faltar), nombres, correo institucional (único, en minúsculas), año de ingreso (solo estudiantes) y `estado` (`PENDIENTE` → `REGISTRADO` al crear la cuenta, con `usuario_id`; `RETIRADO` desactiva la cuenta). Nada más: ni código de alumno, ni créditos, ni promedio. Ver "Padrón y cuentas" más abajo.         |
| `codigos_verificacion` | Códigos de 6 dígitos enviados por correo, para crear la cuenta (`REGISTRO`) o cambiar la contraseña (`RECUPERACION`, también la bienvenida al personal). Solo el HMAC del código; `intentos`, `verificado_en` y `usado_en` (consumido o reemplazado).                                                                                                                                                                                                                                                                        |
| `cursos`               | Curso dictado en un periodo (`codigo` + `periodo` es único) con su docente.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `horarios`             | Bloques semanales del curso: `dia_semana` ISO (1 = lunes), hora de inicio y de fin, aula.                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `matriculas`           | Estudiante en un curso en un periodo (único por los tres).                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `periodos_academicos`  | Los periodos (`26A`, `26B`…, como en e-UNDAC) con su primer y último día. Los carga dirección en `/admin/periodos`; los tableros cuentan por ellos. No se solapan (restricción `EXCLUDE` con `daterange`) y el nombre es único.                                                                                                                                                                                                                                                                                              |

Con `horarios` y `matriculas` se calcula qué clases pierde un estudiante en las fechas de un
trámite (ver `clases_afectadas`).

### Eventos y equipos

| Tabla              | Qué guarda                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `eventos`          | Hackatones, congresos, concursos, etc. Pasan por `BORRADOR → PENDIENTE → VERIFICADO` (o `RECHAZADO` / `ARCHIVADO`). Si vienen del agregador, `fuente_id` + `fuente_externa_ref` es único para no duplicar. Al rechazar se guarda `motivo_rechazo`. `fuente_hash` es el SHA-256 del contenido de origen, para que el agregador salte lo que no cambió. `editado_a_mano_en` lo marca cada PATCH de la API: desde entonces el agregador no vuelve a tocar el evento. |
| `etiquetas`        | Catálogo de temas con color.                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `evento_etiquetas` | Relación N a N entre eventos y etiquetas.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `inscripciones`    | Un estudiante se anota en un evento (opcionalmente dentro de un equipo).                                                                                                                                                                                                                                                                                                                                                                                          |
| `equipos`          | Equipos que se forman para un evento, con líder, cupo y si aceptan postulaciones.                                                                                                                                                                                                                                                                                                                                                                                 |
| `equipo_miembros`  | Integrantes del equipo y su rol técnico.                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `postulaciones`    | Pedido de un estudiante para unirse a un equipo abierto.                                                                                                                                                                                                                                                                                                                                                                                                          |
| `fuentes_externas` | Sitios que lee el agregador (`API`, `RSS`, `HTML`). `codigo` enlaza con `apps/agregador/src/fuentes/<codigo>.ts` y `config` (JSON) se pasa a esa fuente. Con `auto_verificar`, que decide un ADMIN, sus eventos nacen VERIFICADO. Lleva `ultima_corrida` y `ultimo_error` (nulo si salió bien).                                                                                                                                                                   |

### Trámites

| Tabla                    | Qué guarda                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tipos_tramite`          | Catálogo de trámites: formulario (`esquema_campos`), si requiere evento, si pide el rango salida–retorno (`pide_fechas`), si es grupal, si admite monto, si genera constancia y desde qué tipos de evento se pide (`tipos_evento`; la ficha del evento los ofrece y la API no deja vincular un evento de otro tipo).                                                                                                                                                                                                                                                                                                                                                                                                  |
| `pasos_aprobacion`       | Cadena de aprobación de cada tipo: `orden` 1, 2, 3… y el rol que decide en cada paso.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `solicitudes`            | Una instancia de trámite. `datos` contiene las respuestas al formulario; `paso_actual` apunta a `pasos_aprobacion.orden` y `paso_iniciado_en` marca desde cuándo espera ese paso (de ahí corre su `dias_limite`). `fecha_salida` / `fecha_retorno` son los días que el estudiante deja de asistir: con ellas (o, si faltan, con las del evento) se calculan las clases afectadas. Un evento con solicitudes no se puede borrar (`ON DELETE RESTRICT`). `docente_responsable_id` es quien firma los pasos TUTOR y DOCENTE: es opcional en `BORRADOR` y obligatorio desde el envío si la cadena tiene alguno de esos pasos, y al enviar debe tener vigente el rol DOCENTE o TUTOR (las dos cosas las exige un trigger). |
| `participantes`          | Personas incluidas en la solicitud (siempre al menos el solicitante, como `LIDER`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `aprobaciones`           | Cada decisión de un aprobador. **Solo inserción.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `reenvios`               | Cada vez que el estudiante reenvía una solicitud observada: el paso al que vuelve y el momento exacto. Con él, los tiempos de respuesta de quien firma salen exactos después de una observación. **Solo inserción.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `clases_afectadas`       | Clases que cada participante pierde por el trámite, el docente a notificar y el estado de esa notificación. Indexada por `(docente_id, fecha)` para la bandeja del docente.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `correlativos_solicitud` | Último número de código usado por tipo de trámite y año (`HACKATON-2026-000001`). Se incrementa de forma atómica.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `presupuestos`           | Bolsa por periodo para apoyos económicos: total y monto comprometido.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

### Documentos y cierre

| Tabla         | Qué guarda                                                                                                                                                                                                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `plantillas`  | Plantillas HTML de los documentos de cada tipo de trámite (oficio, carta de presentación…).                                                                                                                                                                                          |
| `documentos`  | Archivos asociados a una solicitud: `GENERADO` (lo produce el worker desde una plantilla) o `ADJUNTO` (lo sube un usuario). Guarda la clave en MinIO, su hash y, si se subio, el nombre original, el tipo MIME y el tamaño; el id del documento queda en `solicitudes.datos[campo]`. |
| `reportes`    | Informe del estudiante al volver del evento (uno por solicitud): resultado, certificado y calificación del evento.                                                                                                                                                                   |
| `constancias` | Constancia emitida a cada participante, con un código público de verificación (para el QR) y el hash del PDF.                                                                                                                                                                        |

### Soporte

| Tabla            | Qué guarda                                                                                                                                                                                                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `notificaciones` | Avisos a usuarios. Todo aviso nace con canal `APP` (se ve en la aplicación); `PUSH`, `CORREO` y `TELEGRAM` son formas de entregarlo además, no alternativas. `enviada_en` nulo significa que todavía está en cola.                                             |
| `suscripciones`  | Qué quiere seguir cada usuario (un tipo de evento, una etiqueta o un organizador) y por qué canal.                                                                                                                                                             |
| `auditoria`      | Registro de toda acción relevante con instantáneas `antes` / `despues`. **Solo inserción.**                                                                                                                                                                    |
| `tokens_refresh` | Refresh tokens de sesión, guardados como SHA-256. Rotan en cada uso; ver "Sesiones" más abajo.                                                                                                                                                                 |
| `configuracion`  | Una sola fila (`id = 1`, CHECK `configuracion_una_fila`): el correo que configura el ADMIN en `/admin/correo` (servidor, puerto, cuenta, remitente, la contraseña de aplicación cifrada con `CORREO_CLAVE` y `correo_probado_en`) y el contacto del agregador. |

### Enums añadidos

Además de los siete enums del dominio (`RolUsuario`, `TipoEvento`, `ModalidadEvento`,
`EstadoEvento`, `EstadoSolicitud`, `Decision`, `Canal`), los campos `estado`, `tipo`, `rol` y
`resultado` que la especificación dejaba abiertos usan enums propios (`EstadoMatricula`,
`EstadoInscripcion`, `EstadoEquipo`, `EstadoMiembro`, `EstadoPostulacion`, `TipoFuente`,
`RolParticipante`, `EstadoNotificacionClase`, `TipoDocumento`, `ResultadoEvento`,
`TipoSuscripcion`, `EstadoPadron`, `PropositoCodigo`), para que la base rechace valores inválidos.

## Decisiones de diseño

### 1. Por qué `solicitudes.datos` es JSON

Los trámites son **datos, no código**. Cada tipo de trámite pide cosas distintas: un congreso
pide el título de la ponencia, una visita técnica pide la empresa y el transporte, la movilidad
pide la universidad de destino y el semestre. Si cada campo fuera una columna habría dos
caminos, y los dos son malos:

- una tabla por tipo de trámite, con lo que cada trámite nuevo exige migración, modelo, módulo y
  pantalla nuevos;
- una tabla `solicitudes` con decenas de columnas casi siempre nulas.

En su lugar, `tipos_tramite.esquema_campos` describe el formulario (clave, etiqueta, tipo,
obligatorio, opciones) y `solicitudes.datos` guarda las respuestas. La API valida `datos` contra
`esquema_campos` en tiempo de ejecución (con zod, construyendo el validador desde el esquema) y
la web dibuja el formulario a partir del mismo esquema. **Agregar un trámite es insertar una fila
en `tipos_tramite`, sus filas en `pasos_aprobacion` y su plantilla: cero código.**

Los límites de la decisión son deliberados. Lo que el sistema necesita para consultar, filtrar o
mantener la integridad referencial **no** va en el JSON, sino en columnas: `estado`,
`paso_actual`, `evento_id`, `solicitante_id`, `monto_solicitado`, `monto_aprobado` y las fechas.
El JSON solo contiene lo que se muestra y se imprime, no lo que gobierna el flujo.

### 2. Por qué `participantes` existe desde el inicio

Cualquier trámite puede ser grupal: un equipo de hackatón, un grupo de visita técnica o varios
estudiantes que piden apoyo económico juntos. Si el modelo empezara con "una solicitud = un
solicitante" y después se agregaran los grupos, cada regla escrita con ese supuesto tendría que
reescribirse: a quién se le calculan las clases afectadas, a quién se emite constancia, a quién
se notifica, quién puede ver la solicitud.

Por eso **toda** solicitud tiene filas en `participantes`, incluso la individual (con una sola
fila, el solicitante como `LIDER`). Toda la lógica se escribe una sola vez como "para cada
participante…" y funciona igual con 1 o con 6 personas. `tipos_tramite.es_grupal` solo indica si
el formulario permite agregar más de uno; no cambia el modelo. `confirmado` registra que cada
integrante aceptó ser incluido, para que nadie quede comprometido en un trámite sin saberlo.

**Participantes que todavía no tienen cuenta.** Un docente que arma una visita técnica con 30
estudiantes no puede esperar a que todos se registren: los busca en el padrón y los agrega. Esa
persona entra a `participantes` como cualquier otra, con `padron_id` (su fila en
`padron_estudiantes`) y `usuario_id` en null. Así la regla no se rompe: sigue siendo una fila de
`participantes`, no una tabla aparte de "invitados".

- La fila tiene su propio `id` (la clave ya no puede ser `(solicitud_id, usuario_id)`), con dos
  únicos, `(solicitud_id, usuario_id)` y `(solicitud_id, padron_id)`, para no repetir a nadie.
  Quien ya tiene cuenta y viene del padrón lleva los dos.
- CHECK `participantes_cuenta_o_padron`: al menos uno de los dos. CHECK
  `participantes_lider_con_cuenta`: el `LIDER` (el solicitante) siempre tiene cuenta.
- Al agregarla le llega un correo: «Te agregaron a la solicitud de … en Convoca; crea tu cuenta
  para seguirla». Si el correo falla, igual queda agregada.
- Cuando crea su cuenta (`completarRegistro`), en la misma transacción se le pone su
  `usuario_id` a toda fila con su `padron_id`: entra y ya ve la solicitud en sus trámites.
- Mientras no tenga cuenta, cuenta como participante para enviar, pero no recibe avisos en la
  app ni tiene clases afectadas (no tiene matrículas). Las clases se calculan al pedirlas, así
  que aparecen solas cuando crea su cuenta y se matricula; `GET .../clases-afectadas` dice
  cuántos faltan (`sinCuenta`).
- Un `RETIRADO` del padrón no se puede agregar. Nunca se expone el correo del padrón: la búsqueda
  (`GET /api/solicitudes/estudiantes`) devuelve nombre, año de ingreso y, si tiene cuenta, su
  código.

### 3. Por qué `aprobaciones` y `auditoria` no se actualizan nunca

Son el registro de quién decidió qué y cuándo. Una aprobación de un permiso institucional tiene
valor de firma: si se pudiera editar, no habría forma de probar qué se aprobó realmente.

- **`aprobaciones`**: cada decisión es una fila nueva. Si el tutor observa una solicitud y el
  estudiante la corrige, la nueva decisión del tutor es otra fila para el mismo paso; la vigente
  es la última. Así queda la historia completa (observada → corregida → aprobada) sin
  reconstruirla desde la auditoría. `hash_firma` = sha256(hash de la fila anterior de la misma
  solicitud + contenido canónico de esta decisión), ver `src/dominio/solicitudes/firma.ts`: las
  decisiones forman una cadena y alterar o quitar una rompe todas las siguientes. Un paso
  opcional que vence sin decisión queda como `OMITIDA` con `aprobador_id` nulo (lo firma el
  sistema; un `CHECK` impide un aprobador nulo en cualquier otra decisión). La clave foránea
  hacia `solicitudes` es `RESTRICT`: borrar una solicitud no puede llevarse su historial.
  Al observar, `campos_observados` guarda las claves de los campos a corregir (validadas
  contra el tipo: columnas que usa, `participantes` y cada campo de `esquema_campos`); al
  aprobar un trámite con monto, `monto_aprobado` es lo que aprueba ese paso (no pasa de lo
  solicitado ni de lo que aprobó el paso anterior; el final, copiado en
  `solicitudes.monto_aprobado`, es el de la última aprobación). Los dos entran al hash solo
  cuando tienen valor, así las firmas anteriores a esas columnas siguen verificando, y dos
  `CHECK` impiden campos fuera de una observación o monto fuera de una aprobación.
- **`reenvios`**: el momento de cada reenvío tras una observación, con el mismo trigger.
- **`auditoria`**: guarda instantáneas `antes` / `despues` de cada cambio relevante. Un registro
  de auditoría editable no sirve como registro de auditoría.

Por eso ninguna de las dos tiene columna `actualizado_en`, y la regla está escrita en
`CLAUDE.md` y en el propio `schema.prisma`. Además la base la hace cumplir: la migración
`aprobaciones_auditoria_solo_insercion` agrega triggers que rechazan cualquier `UPDATE` o `DELETE`
sobre las dos tablas, aunque venga de SQL manual. `TRUNCATE` no está cubierto: en producción el
usuario de la aplicación no debe tener ese privilegio.

### 4. Auditoría automática

La migración `auditoria_automatica` pone un trigger `AFTER INSERT OR UPDATE OR DELETE` en cada
tabla del dominio. El trigger inserta en `auditoria` dentro de la misma transacción que el
cambio: acción (`CREAR`, `ACTUALIZAR`, `ELIMINAR`), tabla, clave primaria (las compuestas se unen
con `:`), instantáneas `antes` / `despues` e IP. Así no depende de que cada servicio se acuerde de
auditar, cubre las escrituras anidadas de Prisma y las masivas, y nunca queda un cambio confirmado
sin su fila (ni una fila de un cambio que se deshizo).

Para saber quién hizo el cambio, `src/lib/prisma.ts` ejecuta cada escritura hecha durante una
petición en una transacción que antes fija `convoca.usuario_id` y `convoca.ip` (con
`set_config(..., true)`, local a esa transacción). Sin petición (semilla, worker, psql) quedan en
`NULL`: es una acción del sistema. Las transacciones interactivas se abren con `transaccion()`
de ese mismo archivo, que también fija el contexto.

Nunca se guardan contraseñas ni tokens: `password_hash`, `codigo_hash` y
`smtp_password_cifrada` se reemplazan por `[oculto]` en las instantáneas y
`tokens_refresh` no tiene trigger. Los eventos de sesión (`LOGIN`, `LOGOUT`,
`REFRESH_REUTILIZADO`) se registran de forma explícita desde el módulo `auth`. **Una tabla nueva
debe recibir su trigger en su propia migración**; un test falla si alguna queda sin él.

### 5. Sesiones

El access token es un JWT HS256 de 15 minutos que solo lleva el id del usuario. Los roles se
leen de `roles_usuario` en cada petición, de modo que un rol vencido o una cuenta desactivada
dejan de valer al instante. El refresh es un valor aleatorio opaco que dura 7 días y viaja en una
cookie `httpOnly`; en `tokens_refresh` se guarda solo su SHA-256. Cada login abre una `familia`
(una sesión). Cada uso del refresh lo marca como usado (`usado_en`) y emite otro de la misma
familia. Si alguien presenta un refresh ya usado es señal de robo, y se revoca la familia entera
(`revocado_en`): tanto el atacante como el usuario legítimo deben volver a iniciar sesión. Las
demás sesiones del usuario siguen activas (es lo que recomienda OAuth: un problema de red en
un equipo no cierra la sesión del celular).

Ventana de gracia de 10 segundos: si llega de nuevo el refresh inmediatamente anterior (su
sucesor todavía no se usó) dentro de los 10 s siguientes a su uso, se devuelve el mismo par que
ya se había emitido en lugar de tratarlo como reuso. Esto cubre dos pestañas que renuevan a la
vez y una respuesta que se perdió en la red. Para poder devolver ese par sin guardarlo en claro,
`sucesor_cifrado` lo guarda cifrado con AES-256-GCM, con una clave derivada (HKDF) del token
anterior: solo quien presenta ese token puede descifrarlo. Pasada la ventana es reuso.

### 6. Padrón y cuentas

Solo un estudiante del padrón de la EFPISC puede crear su cuenta, y la crea él mismo: nadie la
crea por él. El correo institucional sale de una regla (inicial del primer nombre + apellido
paterno + inicial del materno, sin tildes ni espacios: `ldelacruzs@undac.edu.pe`) que
`correoInstitucional()` de `@convoca/compartido` aplica igual en la API y en la web. Como esa
regla permite adivinar el correo de cualquiera, el registro exige un código enviado a ese buzón
(15 minutos, 5 intentos, uno por minuto y cinco por hora).

- El padrón se carga desde `/admin/padron` con el PDF del cuadro de mérito de e-UNDAC, la
  plantilla en Excel o un CSV, en tres pasos: **leer** (`POST /api/padron/leer`, el archivo no
  se guarda), **revisar** (cada fila se clasifica: nueva, ya en el padrón, correo repetido,
  otro dominio, incompleta…) e **importar** (solo filas nuevas, todas o ninguna, en una
  transacción con un candado para que dos importaciones no se crucen).
- Del PDF solo se usan apellidos, nombres y el año de ingreso (los dos primeros dígitos del
  código: `23…` → 2023). El código, los créditos, el promedio y el semestre se descartan en el
  lector: no llegan a la base, a los logs ni a la respuesta.
- El nombre de la cuenta sale del padrón y el estudiante no lo edita: si está mal, dirección lo
  corrige en el padrón y la corrección pasa a su cuenta.
- Un `RETIRADO` no entra: el login le da el mismo error que una contraseña incorrecta y no
  recibe códigos de recuperación.
- El personal no está en el padrón: lo crea un ADMIN en `/admin/usuarios` con una contraseña
  asignada (escrita o generada, se muestra una sola vez), que la persona cambia al entrar por
  primera vez (`debe_cambiar_contrasena`).
- **Sin correo activo** (ninguno probado en `/admin/correo`) no hay código. Quien está en el
  padrón pide su cuenta con su correo y una contraseña (`POST /api/auth/registro/sin-correo`):
  queda `pendiente_aprobacion`, inactiva, y su fila del padrón sigue `PENDIENTE`. Para no
  revelar el nombre de nadie a quien adivine un correo, en ese modo la respuesta solo dice si es
  estudiante o docente. Al **aprobar**, el ADMIN la activa y la fila pasa a `REGISTRADO`. Al
  **rechazar**, se borran la cuenta y sus roles, y el correo queda libre. Tampoco hay «Olvidé
  mi contraseña»: el ADMIN la restablece con una contraseña temporal, que cierra las sesiones
  abiertas y hay que cambiar al entrar.

## Datos semilla

`make seed` (idempotente, se puede repetir sin duplicar nada) carga:

- **7 tipos de trámite** con su formulario y su cadena de aprobación:

  | Código            | Grupal | Evento | Monto | Cadena                      |
  | ----------------- | ------ | ------ | ----- | --------------------------- |
  | `HACKATON`        | sí     | sí     | no    | TUTOR → DIRECTOR            |
  | `CONGRESO`        | no     | sí     | no    | TUTOR → DIRECTOR → DECANO   |
  | `VISITA_TECNICA`  | sí     | no     | no    | DOCENTE → DIRECTOR → DECANO |
  | `MOVILIDAD`       | no     | no     | no    | TUTOR → DIRECTOR → DECANO   |
  | `PRACTICAS`       | no     | no     | no    | TUTOR → DIRECTOR            |
  | `APOYO_ECONOMICO` | sí     | no     | sí    | DIRECTOR → DECANO           |
  | `JUSTIFICACION`   | no     | no     | no    | DOCENTE                     |

- **8 usuarios de personal**, uno por rol: `<rol>@convoca.test` (por ejemplo
  `director@convoca.test`), más un segundo tutor, `tutor2@convoca.test`, todos con contraseña
  `Convoca2026!`. Ningún estudiante: los reales se registran desde el padrón, y el inventado
  `estudiante@convoca.test` lo crea la semilla demo. La semilla se niega a correr con
  `NODE_ENV=production`.
- **3 cursos del ciclo VII, periodo 26B** (la semilla demo matricula en los tres a
  `estudiante@`):

  | Día       | Hora        | Curso                             | Docente |
  | --------- | ----------- | --------------------------------- | ------- |
  | Lunes     | 08:00–10:00 | SIS-701 Ingeniería de Software II | DOCENTE |
  | Lunes     | 14:00–16:00 | SIS-703 Inteligencia Artificial   | TUTOR   |
  | Martes    | 10:00–12:00 | SIS-702 Base de Datos II          | DOCENTE |
  | Miércoles | 08:00–10:00 | SIS-701 (laboratorio)             | DOCENTE |
  | Jueves    | 10:00–12:00 | SIS-702 (laboratorio)             | DOCENTE |
  | Viernes   | 08:00–10:00 | SIS-703 (laboratorio)             | TUTOR   |

- **2 eventos** cuyas fechas se cruzan a propósito con esos horarios:
  - Hackatón (VERIFICADO), de miércoles a viernes: el primer miércoles a 7 días o más de la
    fecha en que se siembra (`fechasDeLaHackaton()`), para que nunca quede en el pasado; cierra
    sus inscripciones el viernes anterior. Afecta SIS-701 del miércoles, SIS-702 del jueves y
    SIS-703 del viernes.
  - Congreso (PENDIENTE), de lunes a miércoles de la semana siguiente: afecta los dos bloques
    del lunes, SIS-702 del martes y SIS-701 del miércoles.
- **4 etiquetas**, ya normalizadas (`inteligencia artificial`, `mineria`, …).
- **2 solicitudes ENVIADAS** de `estudiante@` (las siembra la semilla demo con él), en el paso 1, con sus formularios completos y sus
  adjuntos obligatorios (un PDF de ejemplo subido a MinIO, con su fila en `documentos`): la
  semilla necesita PostgreSQL y MinIO. `test/integracion/semilla.test.ts` corre la semilla y
  comprueba que la máquina de estados deja llegar a cada solicitud al estado sembrado. El
  contador de códigos queda al día con los códigos sembrados.
  - `HACKATON-2026-000001` (hackatón), con `tutor@` como docente responsable. La firma
    `tutor@`; `tutor2@` recibe 403.
  - `JUSTIFICACION-2026-000001`, con `docente@` como docente responsable.
- **1 fuente del agregador**, `devpost`, activa y con `auto_verificar` para que la cartelera de
  desarrollo no nazca vacía (`npm run agregador -- --dry-run` muestra qué importaría).

### Semilla demo

`make seed-demo` corre la semilla base y despues `apps/api/prisma/seed-demo.ts`, que carga un
semestre realista para que los tableros del Inicio se vean vivos:

- **120 estudiantes** de las promociones 2019–2026 (`a<codigo>@demo.convoca.test`, codigo
  `AAAA20NNNN`, ciclo segun el anio de ingreso), dos tutores y un docente mas; misma contrasena.
- **15 eventos verificados**, pasados y futuros, con fechas **relativas al dia en que se siembra**
  (los cierres siempre quedan por venir).
- **40 solicitudes en todos los estados** (BORRADOR a CERRADA), con participantes, adjuntos y sus
  firmas. Cada una llega a su estado aplicando la maquina de estados real (`transicion`), y las
  firmas se encadenan con `calcularHashFirma`; `semilla.test.ts` lo vuelve a comprobar.
  `estudiante@` tiene un hackaton cerrado y un congreso en curso este semestre; `tutor@`,
  `docente@` y `director@` tienen pendientes con distintos dias de espera.
- El **presupuesto** del semestre actual (S/ 15 000).

Es idempotente (usuarios y eventos por email y titulo; una solicitud que ya existe no se toca,
porque `aprobaciones` es solo de insercion) y se niega a correr con `NODE_ENV=production`. Para
volver a fechas frescas, recrea la base de desarrollo.
