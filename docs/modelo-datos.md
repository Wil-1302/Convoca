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
- Las migraciones solo se generan con `make migrate NAME=descripcion`; nunca se editan a mano.

## Tablas

### Personas y académico

| Tabla           | Qué guarda                                                                                                                                                                  |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `usuarios`      | Toda persona del sistema. `codigo_alumno` solo para estudiantes. Contraseña con scrypt (`src/lib/password.ts`).                                                             |
| `roles_usuario` | Roles con vigencia (`vigente_desde`, `vigente_hasta`). Una persona puede ser docente y además director durante un periodo; al terminar se cierra la vigencia y no se borra. |
| `cursos`        | Curso dictado en un periodo (`codigo` + `periodo` es único) con su docente.                                                                                                 |
| `horarios`      | Bloques semanales del curso: `dia_semana` ISO (1 = lunes), hora de inicio y de fin, aula.                                                                                   |
| `matriculas`    | Estudiante en un curso en un periodo (único por los tres).                                                                                                                  |

Con `horarios` y `matriculas` se calcula qué clases pierde un estudiante en las fechas de un
trámite (ver `clases_afectadas`).

### Eventos y equipos

| Tabla              | Qué guarda                                                                                                                                                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `eventos`          | Hackatones, congresos, concursos, etc. Pasan por `BORRADOR → PENDIENTE → VERIFICADO` (o `RECHAZADO` / `ARCHIVADO`). Si vienen del agregador, `fuente_id` + `fuente_externa_ref` es único para no duplicar. |
| `etiquetas`        | Catálogo de temas con color.                                                                                                                                                                               |
| `evento_etiquetas` | Relación N a N entre eventos y etiquetas.                                                                                                                                                                  |
| `inscripciones`    | Un estudiante se anota en un evento (opcionalmente dentro de un equipo).                                                                                                                                   |
| `equipos`          | Equipos que se forman para un evento, con líder, cupo y si aceptan postulaciones.                                                                                                                          |
| `equipo_miembros`  | Integrantes del equipo y su rol técnico.                                                                                                                                                                   |
| `postulaciones`    | Pedido de un estudiante para unirse a un equipo abierto.                                                                                                                                                   |
| `fuentes_externas` | Sitios que lee el agregador (`API`, `RSS`, `HTML`), con su configuración en JSON.                                                                                                                          |

### Trámites

| Tabla              | Qué guarda                                                                                                                                                                                     |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tipos_tramite`    | Catálogo de trámites: formulario (`esquema_campos`), si requiere evento, si es grupal, si admite monto y si genera constancia.                                                                 |
| `pasos_aprobacion` | Cadena de aprobación de cada tipo: `orden` 1, 2, 3… y el rol que decide en cada paso.                                                                                                          |
| `solicitudes`      | Una instancia de trámite. `datos` contiene las respuestas al formulario; `paso_actual` apunta a `pasos_aprobacion.orden`. Un evento con solicitudes no se puede borrar (`ON DELETE RESTRICT`). |
| `participantes`    | Personas incluidas en la solicitud (siempre al menos el solicitante, como `RESPONSABLE`).                                                                                                      |
| `aprobaciones`     | Cada decisión de un aprobador. **Solo inserción.**                                                                                                                                             |
| `clases_afectadas` | Clases que cada participante pierde por el trámite, el docente a notificar y el estado de esa notificación. Indexada por `(docente_id, fecha)` para la bandeja del docente.                    |
| `presupuestos`     | Bolsa por periodo para apoyos económicos: total y monto comprometido.                                                                                                                          |

### Documentos y cierre

| Tabla         | Qué guarda                                                                                                                                                      |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `plantillas`  | Plantillas HTML de los documentos de cada tipo de trámite (oficio, carta de presentación…).                                                                     |
| `documentos`  | Archivos asociados a una solicitud: `GENERADO` (lo produce el worker desde una plantilla) o `ADJUNTO` (lo sube un usuario). Guarda la clave en MinIO y su hash. |
| `reportes`    | Informe del estudiante al volver del evento (uno por solicitud): resultado, certificado y calificación del evento.                                              |
| `constancias` | Constancia emitida a cada participante, con un código público de verificación (para el QR) y el hash del PDF.                                                   |

### Soporte

| Tabla            | Qué guarda                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| `notificaciones` | Mensajes a usuarios por `PUSH`, `CORREO` o `TELEGRAM`. `enviada_en` nulo significa que todavía está en cola. |
| `suscripciones`  | Qué quiere seguir cada usuario (un tipo de evento, una etiqueta o un organizador) y por qué canal.           |
| `auditoria`      | Registro de toda acción relevante con instantáneas `antes` / `despues`. **Solo inserción.**                  |

### Enums añadidos

Además de los siete enums del dominio (`RolUsuario`, `TipoEvento`, `ModalidadEvento`,
`EstadoEvento`, `EstadoSolicitud`, `Decision`, `Canal`), los campos `estado`, `tipo`, `rol` y
`resultado` que la especificación dejaba abiertos usan enums propios (`EstadoMatricula`,
`EstadoInscripcion`, `EstadoEquipo`, `EstadoMiembro`, `EstadoPostulacion`, `TipoFuente`,
`RolParticipante`, `EstadoNotificacionClase`, `TipoDocumento`, `ResultadoEvento`,
`TipoSuscripcion`), para que la base rechace valores inválidos.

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
fila, el solicitante como `RESPONSABLE`). Toda la lógica se escribe una sola vez como "para cada
participante…" y funciona igual con 1 o con 6 personas. `tipos_tramite.es_grupal` solo indica si
el formulario permite agregar más de uno; no cambia el modelo. `confirmado` registra que cada
integrante aceptó ser incluido, para que nadie quede comprometido en un trámite sin saberlo.

### 3. Por qué `aprobaciones` y `auditoria` no se actualizan nunca

Son el registro de quién decidió qué y cuándo. Una aprobación de un permiso institucional tiene
valor de firma: si se pudiera editar, no habría forma de probar qué se aprobó realmente.

- **`aprobaciones`**: cada decisión es una fila nueva. Si el tutor observa una solicitud y el
  estudiante la corrige, la nueva decisión del tutor es otra fila para el mismo paso; la vigente
  es la última. Así queda la historia completa (observada → corregida → aprobada) sin
  reconstruirla desde la auditoría. `hash_firma` sella el contenido de la decisión y de los datos
  aprobados, de modo que alterar una fila es detectable. La clave foránea hacia `solicitudes` es
  `RESTRICT`: borrar una solicitud no puede llevarse su historial.
- **`auditoria`**: guarda instantáneas `antes` / `despues` de cada cambio relevante. Un registro
  de auditoría editable no sirve como registro de auditoría.

Por eso ninguna de las dos tiene columna `actualizado_en`, y la regla está escrita en
`CLAUDE.md` y en el propio `schema.prisma`. Hoy la garantía depende del código (los servicios
solo hacen `create` sobre estas tablas). Se puede reforzar en la base con un trigger que rechace
`UPDATE` y `DELETE`, o retirando esos permisos al usuario de la aplicación.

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
  | `APOYO_ECONOMICO` | sí     | sí     | sí    | DIRECTOR → DECANO           |
  | `JUSTIFICACION`   | no     | no     | no    | DOCENTE                     |

- **8 usuarios**, uno por rol: `<rol>@convoca.test` (por ejemplo `estudiante@convoca.test`), con
  contraseña `Convoca2026!`. La semilla se niega a correr con `NODE_ENV=production`.
- **3 cursos del ciclo VII, periodo 2026-II**, con el estudiante matriculado en los tres:

  | Día       | Hora        | Curso                             | Docente |
  | --------- | ----------- | --------------------------------- | ------- |
  | Lunes     | 08:00–10:00 | SIS-701 Ingeniería de Software II | DOCENTE |
  | Lunes     | 14:00–16:00 | SIS-703 Inteligencia Artificial   | TUTOR   |
  | Martes    | 10:00–12:00 | SIS-702 Base de Datos II          | DOCENTE |
  | Miércoles | 08:00–10:00 | SIS-701 (laboratorio)             | DOCENTE |
  | Jueves    | 10:00–12:00 | SIS-702 (laboratorio)             | DOCENTE |
  | Viernes   | 08:00–10:00 | SIS-703 (laboratorio)             | TUTOR   |

- **2 eventos** cuyas fechas se cruzan a propósito con esos horarios:
  - Hackatón (VERIFICADO), miércoles 9 a viernes 11 de diciembre de 2026: afecta SIS-701 del
    miércoles, SIS-702 del jueves y SIS-703 del viernes.
  - Congreso (PENDIENTE), lunes 14 a miércoles 16 de diciembre de 2026: afecta los dos bloques del
    lunes, SIS-702 del martes y SIS-701 del miércoles.
