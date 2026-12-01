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
`EN_REVISION`, con el rol del paso vigente). Un DOCENTE, ademas, solo alcanza solicitudes donde
algun estudiante participante esta matriculado en un curso suyo. Ningun rol, ni ADMIN, salta las
reglas: si debe pasar, se agrega `tieneRol('ADMIN')` a la lista.

## Tests

`make test` corre los unitarios (sin servicios) y los de integracion (`test/integracion`), que
usan una base aparte, `convoca_test`, en el PostgreSQL de `make infra`. La base se crea y se
migra sola antes de correrlos y se vacia al inicio de cada archivo.

## Estado actual

Modulos: `salud` (`GET /api/salud`) y `auth` (`/api/auth/login`, `refresh`, `logout`, `yo`).
`temporal` (`GET /api/temporal/solicitudes/:id`) existe solo para verificar rbac de punta a punta
y se elimina cuando exista el modulo de solicitudes. El modelo de datos y su semilla estan en
[modelo-datos.md](modelo-datos.md).
