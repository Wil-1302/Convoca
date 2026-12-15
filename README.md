# Convoca

Convocatorias y tramites institucionales de la Escuela de Formacion Profesional de Ingenieria
de Sistemas y Computacion (EFPISC) de la UNDAC.

## Requisitos

- Node.js 20.19+ (`.nvmrc`)
- Docker con Docker Compose
- GNU Make

## Primer arranque

```bash
make install   # dependencias npm
make dev       # crea .env si falta, levanta postgres/redis/minio, API (:4000) y web (:5173)
```

Verificacion:

```bash
curl http://localhost:4000/api/salud
```

Responde `200` con `estado: "ok"` si postgres, redis y minio estan accesibles, o `503` con
`estado: "degradado"` indicando que componente fallo.

Consola de MinIO: http://localhost:9001 (credenciales `MINIO_ROOT_*` del `.env`).

## Probar la v1

Con `make dev` corriendo y `make seed-demo` hecho (la semilla base mas un semestre inventado con
120 estudiantes y 40 tramites que llenan los tableros), entra en http://localhost:5173 con
cualquiera de estas cuentas; la contraseña de todas es `Convoca2026!`. Con solo `make seed` no
hay ningun estudiante: se registran en `/registro` desde el padron (`/admin/padron`, como
`admin@`). Mientras no haya correo probado en `/admin/correo`, la cuenta queda pendiente y la
aprueba `admin@` en «Cuentas»; con correo, en desarrollo el codigo de 6 digitos sale en la
consola de la API (`CORREO_MODO=consola`).

| Cuenta                                                                                         | Rol                                                                    |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `estudiante@convoca.test`                                                                      | Estudiante (solo con `make seed-demo`): cartelera, eventos y tramites  |
| `tutor@convoca.test`                                                                           | Tutora: firma el primer paso cuando la eliges como docente responsable |
| `director@convoca.test`                                                                        | Direccion: firma el ultimo paso y verifica eventos                     |
| `docente@convoca.test`, `decano@convoca.test`, `secretaria@convoca.test`, `admin@convoca.test` | Otros roles                                                            |

El guion, paso a paso:

0. Al entrar llegas al **Inicio**: el tablero de tu rol (tu temporada, tu mesa de firmas o la
   escuela en vivo).
1. Como estudiante, ve a **Cartelera**, filtrala (Presencial, busca "andina"), abre la hackaton
   y pulsa **Hacer un trámite**: elige el permiso para la hackaton (desde la ficha se ofrecen los
   trámites que aplican a ese tipo de evento).
2. Llena la mitad del formulario (equipo, docente responsable, fechas), vete a **Mis tramites**
   y vuelve: el borrador sigue ahi. Elige "Si" en la justificacion, adjunta un PDF como
   constancia y **Envia**.
3. En el tramite ves el paso actual y las clases que se pierden.
4. Como tutora, abre la **Bandeja**, entra en la solicitud y **Observala** con un comentario.
5. Como estudiante, la campana muestra el aviso: abre el tramite, completa el reto y
   **Reenvia**.
6. La tutora **Aprueba** y despues direccion **Aprueba**: la solicitud queda APROBADA, con el
   sello y cada firma en la linea.
7. Como estudiante, **Publica un evento**; como direccion, en **Bandeja → Eventos por
   verificar**, **Verificalo**: ya aparece en la cartelera.

El mismo guion corre solo con Playwright, contra una base aparte (`<base>_e2e`, se recrea en
cada corrida; nunca toca la de desarrollo):

```bash
npx playwright install chromium   # la primera vez
make e2e                          # deja una captura de cada paso en e2e/capturas/
```

## Comandos

`make help` lista todos los atajos (`dev`, `migrate`, `seed`, `test`, `logs`, ...).

Las reglas de arquitectura y convenciones estan en [CLAUDE.md](CLAUDE.md).
