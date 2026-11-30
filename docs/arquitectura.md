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

## Estado actual

Solo existe el modulo `salud` (`GET /api/salud`), que verifica postgres, redis y minio.
El modelo de datos completo y su semilla estan listos (ver [modelo-datos.md](modelo-datos.md));
los modulos del dominio y las pantallas se crean en sesiones posteriores.
