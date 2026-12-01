# Frontend web

## Inicio

Desde la raiz del monorepo, ejecuta `make dev`. La web queda en
`http://localhost:5173` y Vite reenvia `/api` a la API en el puerto 4000. `make dev` inicia
PostgreSQL, Redis y MinIO con Docker Compose antes de la API y la web. El primer arranque
requiere `.env`, migraciones y `make seed`; `make install` genera el cliente Prisma y compila
`@convoca/compartido`.

La semilla de desarrollo crea las cuentas `<rol>@convoca.test` con la contraseña
`Convoca2026!`. No uses estas credenciales fuera de desarrollo.

## Funcionalidad disponible

- Inicio de sesión, renovación silenciosa, recuperación de sesión al recargar y cierre de sesión.
  El access token se mantiene en memoria; el refresh token solo viaja en la cookie HttpOnly del
  backend.
- Inicio con información real de eventos y solicitudes devueltos por la API.
- Cartelera con búsqueda, tipo, modalidad, fechas, gratuidad, certificado, verificación y cursor;
  ficha del evento e inscripción.
- Listado, filtro por estado, detalle, participantes, firmas, documentos y edición/eliminación de
  borradores de solicitudes.
- Alta y edición de borradores con campos dibujados desde `esquemaCampos` y validación mediante
  `construirEsquemaDatos` de `@convoca/compartido`.
- Perfil a partir de `GET /api/auth/yo` y navegación institucional condicionada a roles vigentes.

## Integración

Las solicitudes HTTP están centralizadas en `apps/web/src/services/api.ts`. Todas consumen el
envoltorio `{ data }` y convierten `{ error: { codigo, mensaje } }` en errores tipados. Ante un
401 la capa renueva una vez el access token y reintenta; la cookie de refresh no se expone a
JavaScript.

| Pantalla / acción | Endpoint                                                                                                                                      |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Sesión            | `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/yo`                                                 |
| Eventos           | `GET /api/eventos`, `GET /api/eventos/:id`, `POST /api/eventos/:id/inscribirse`                                                               |
| Tipos de trámite  | `GET /api/tipos-tramite`                                                                                                                      |
| Solicitudes       | `GET /api/solicitudes/mias`, `GET /api/solicitudes/:id`, `POST /api/solicitudes`, `PATCH /api/solicitudes/:id`, `DELETE /api/solicitudes/:id` |

## Funcionalidad pendiente en backend

La implementación se basa en rutas registradas en `apps/api/src/app.ts`, no solo en la
documentación:

- No existe endpoint para consultar las inscripciones propias, ni la lista de eventos indica si
  el usuario ya está inscrito. Por ello “Mis inscripciones” informa esta limitación y no simula
  resultados. Cancelar inscripción se soporta en `DELETE /api/eventos/:id/inscribirse`, pero la
  UI no puede ofrecerlo con seguridad hasta que la API exponga el estado de inscripción.
- No hay endpoint para subir documentos; los campos `archivo` aceptan el ID de un documento ya
  existente y la UI explica esa limitación.
- No hay búsqueda de eventos para asociarlos desde el formulario ni búsqueda de usuarios para
  elegir docente responsable o gestionar integrantes; por ahora esos valores requieren sus IDs.
- La API no tiene endpoints para enviar una solicitud a aprobación, aprobar, observar, rechazar,
  generar constancias o tramitar notificaciones. Los borradores son funcionales, pero su envío y
  los paneles institucionales quedan pendientes.
- El resumen del inicio deriva sus cifras de las respuestas de listados, no de un endpoint de
  analítica. No se inventan métricas adicionales.
- No existe endpoint de recuperación de contraseña.

## Estructura

`src/pages/` contiene las vistas; `src/components/` reúne estados reutilizables; `src/layouts/`
define la navegación autenticada; `src/session/` mantiene el contexto y hook de sesión;
`src/services/api.ts` centraliza HTTP y `src/utils/` concentra formato y errores. `src/types/`
reexporta tipos sin redefinir los contratos de `@convoca/compartido`. No se añadieron dependencias.
