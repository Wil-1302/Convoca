# Convoca

Plataforma web de la EFPISC (Escuela de Formacion Profesional de Ingenieria de Sistemas y
Computacion) de la UNDAC para:

1. Publicar y descubrir hackatones, congresos, concursos y convocatorias.
2. Tramitar en linea los permisos institucionales para participar, ademas de
   visitas tecnicas, movilidad estudiantil y practicas pre-profesionales.

## Estructura

```
apps/api          Node.js 20 + TypeScript + Express 5 + Prisma
apps/web          React 18 + Vite + TypeScript + TailwindCSS
apps/agregador    Importador de convocatorias externas
packages/compartido  Enums, tipos, esquemas zod y utilidades puras que usan api, agregador y web
infra/            nginx, respaldo y despliegue
docs/             Documentacion del proyecto
```

Comandos: `make help`. Desarrollo: `make dev`. Calidad: `make lint`, `make typecheck`, `make test`.

## Reglas del proyecto (obligatorias)

### Codigo

- TypeScript estricto. **Prohibido `any`** (explicito o implicito). Usa `unknown` y estrecha el tipo.
- Nombres del dominio en espanol (`solicitudes`, `aprobaciones`, `tramites`, `participantes`);
  terminos tecnicos en ingles (`routes`, `controller`, `service`, `schema`, `middleware`).

### Modulos de la API

- Cada modulo vive en `apps/api/src/modulos/<nombre>/` y tiene **exactamente cuatro archivos**:
  `<nombre>.routes.ts`, `<nombre>.controller.ts`, `<nombre>.service.ts`, `<nombre>.schema.ts`.
- Los **controladores no llevan logica de negocio**: leen la solicitud ya validada, llaman al
  servicio y responden.
- Los **servicios son los unicos que pueden usar Prisma** (ESLint lo hace cumplir).
- **Toda entrada se valida con zod** en `*.schema.ts` y se aplica en la ruta con
  `validar({ body, query, params })` de `middleware/validacion.ts`.
- Los errores se lanzan como **`AppError`** (`lib/app-error.ts`) y los traduce
  **`middleware/error.ts`**. Nunca responder errores a mano desde un controlador.
- Formato de respuesta: exito `{ data }` (usar `responder()` de `lib/respuesta.ts`);
  fallo `{ error: { codigo, mensaje } }`.

### Codigo compartido

- Lo que api, agregador y web necesitan por igual va en `@convoca/compartido`
  (`packages/compartido`): enums (generados desde `schema.prisma`, nunca escritos a mano),
  tipos de respuesta, esquemas zod de entrada y funciones puras. Nunca duplicarlo en una app.
- Solo codigo puro: sin Prisma, sin Node, sin red (la web lo empaqueta para el navegador).
- En desarrollo se resuelve a su fuente con la condicion `convoca-fuente` (tsx, vitest y vite
  ya la usan); para produccion se compila a `dist/`.
- Logica de dominio pura (sin Prisma ni reloj) de la API va en `apps/api/src/dominio/`, p. ej.
  la maquina de estados de solicitudes; los servicios la usan y persisten el resultado.

### Datos

- Ninguna fila de la semilla puede estar en un estado al que la maquina de estados no la deja
  llegar (lo comprueba `test/integracion/semilla.test.ts`).
- Las tablas **`aprobaciones` y `auditoria` son solo de insercion**: nunca `update`, nunca `delete`.
  Una correccion es una fila nueva.
- **Los tipos de tramite son datos, no codigo**: un tramite nuevo es una fila en la base mas una
  plantilla, nunca un modulo nuevo.
- **Cualquier tramite puede ser grupal**: usar siempre la tabla `participantes`, incluso cuando hay
  un solo estudiante.
- **Nunca generar un PDF dentro de un request**: se encola (Redis) y lo genera el worker.
- Migraciones: siempre con `make migrate NAME=descripcion`. No editar migraciones ya aplicadas;
  si hace falta SQL propio, crear una migracion nueva con `--create-only`
  (`make migrate NAME=descripcion CREATE_ONLY=1`), escribir el SQL y aplicarla con `make migrate`.
- Modelo de datos explicado en `docs/modelo-datos.md`. Tablas y columnas en snake_case
  (`@@map` / `@map`), modelos en PascalCase singular.
- El cliente de Prisma se genera en `apps/api/src/generated/prisma` (no versionado) y se
  importa desde `generated/prisma/client.js`. Prisma 7 usa el adaptador `@prisma/adapter-pg`.
- Lo que gobierna el flujo de un tramite (estado, paso, montos, fechas, FKs) va en columnas;
  `solicitudes.datos` (Json) solo guarda las respuestas al formulario de `esquemaCampos`.
- Contrasenas: solo con `src/lib/password.ts` (scrypt).
- La auditoria la escriben triggers de la base (ver `docs/modelo-datos.md`, "Auditoria
  automatica"). **Toda tabla nueva lleva su trigger `auditoria_cambios`** en su migracion (un test
  lo verifica). Las transacciones interactivas se abren con `transaccion()` de `lib/prisma.ts`,
  nunca con `prisma.$transaction`, para que la auditoria sepa quien hizo el cambio.

### Seguridad

- Rutas protegidas: `autenticar` (`middleware/auth.ts`) y despues `exige(...roles)` o
  `permite(...reglas)` (`middleware/rbac.ts`). Las reglas de pertenencia viven en
  `modulos/auth/auth.service.ts`.
- Orden de los errores de acceso: **404** si no puede ver el recurso, **403** si lo ve pero no le
  toca la accion, **409** si le toca pero el estado no lo permite.
  - Excepcion: al decidir sobre una solicitud, quien ya firmo en ella y ya no le toca firmar
    recibe **409 `YA_DECIDIDA`** en lugar de 403. Quien firmo puede ver la solicitud, asi que
    decirle que ya decidio no revela nada (`decidir` en `aprobaciones.service.ts`).
- Nunca guardar ni registrar contrasenas ni tokens; los refresh tokens solo como hash.

### Proceso

- **No agregar dependencias sin preguntar primero.**
- No subir `.env` al repositorio. Toda variable nueva va en `.env.example` y en el
  `src/config/env.ts` (zod) de la app que la usa (`apps/api` o `apps/agregador`); si falta,
  esa app no arranca.
- Mensajes de commit **en espanol, en imperativo, una sola linea**
  (ej.: `Agrega modulo de solicitudes`).
- **Ninguna sesion termina con cambios sin commitear.** Antes de cerrar, todo lo hecho queda
  en commits (separados por tema) en la rama de trabajo; `git status` tiene que quedar limpio.
- El remoto es `origin` (GitHub). **Cada vez que integres una rama en main, haz push de main**;
  las ramas de trabajo se suben a origin al terminar cada sesion. Nunca force push.
- **`Padrón_Estudiantes/` no se sube nunca** (datos personales reales; `.gitignore` la excluye).
