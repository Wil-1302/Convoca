# Estado antes de desplegar

Revisado el 14 de diciembre de 2026, sobre `listo-para-desplegar`. Hay dos momentos:

1. **La demo** (ahora): `CONVOCA_DEMO=true`, datos inventados, para que el ingeniero la revise.
   Está lista: ver `docs/despliegue.md`, «Instalación de demostración».
2. **El lanzamiento real**: con estudiantes, docentes y trámites de verdad. Este documento dice
   qué falta para ese día.

Tamaños: **chico** = horas, **mediano** = uno o dos días, **grande** = una semana o más.

## Cada función y los datos de los que depende

| Función                                                                   | Depende de                                                                                                       | ¿Existe el primer día?                                                            | La forma más simple de llenarlo                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Registro de estudiantes (`/registro`)                                     | Padrón cargado y correo SMTP (el código llega al correo institucional)                                           | **No**: ni padrón ni SMTP                                                         | Padrón: el admin importa los PDF del cuadro de mérito de e-UNDAC (uno por semestre de estudios) en `/admin/padron`. SMTP: una cuenta de Google Workspace `@undac.edu.pe` con contraseña de aplicación (`docs/despliegue.md`, paso 4).                                                                          |
| Recuperar contraseña                                                      | SMTP                                                                                                             | **No**                                                                            | El mismo SMTP.                                                                                                                                                                                                                                                                                                 |
| Cuentas de personal (docentes, tutores, secretaría, decanato, promotores) | Que el admin las cree una por una, y SMTP para el correo de bienvenida                                           | **No**: solo existen el DIRECTOR y el ADMIN de `make prod-inicial`                | Una lista de la dirección (nombre, correo institucional, rol) y el admin las crea en `/admin/usuarios`. Son pocas (unas 30): a mano basta. Sin SMTP no pueden elegir su contraseña.                                                                                                                            |
| Pedir un permiso y su cadena de firmas                                    | Tipos de trámite (los carga `make prod-inicial`) y un docente o tutor con rol vigente para «Docente responsable» | Los tipos sí; **los docentes no** hasta que se creen sus cuentas                  | Lo de arriba. Sin al menos un DOCENTE o TUTOR, ningún trámite con ese paso se puede enviar.                                                                                                                                                                                                                    |
| Clases que se pierden                                                     | Cursos, horarios y matrículas del periodo                                                                        | **No**: no hay pantalla ni importación; solo los carga la semilla de desarrollo   | Pedir a la escuela el horario del periodo (curso, docente, día, hora) y las matrículas (código de alumno, curso) en una hoja, e importarla con un script de una vez (`prisma/` con tsx, como la carga inicial). Mientras no estén, la app ya dice «Todavía no tenemos el horario» en lugar de «ninguna clase». |
| Tableros del Inicio (por periodo)                                         | Periodos académicos con sus fechas                                                                               | **No**                                                                            | Dirección o admin los carga en `/admin/periodos` (26A y 26B con las fechas del calendario académico real). Cinco minutos.                                                                                                                                                                                      |
| Participación por semestre (tablero de dirección)                         | El semestre de cada estudiante (lo elige al registrarse)                                                         | Sí, al registrarse; **se queda viejo** al pasar de semestre                       | Ver «Importantes»: actualizarlo al importar cada cuadro de mérito, que ya dice el semestre.                                                                                                                                                                                                                    |
| Presupuesto de apoyos (tablero de dirección)                              | Una fila de presupuesto por periodo                                                                              | **No**: no hay pantalla                                                           | Mientras tanto el tablero dice «Aún no se carga el presupuesto». Un campo «Presupuesto» en el formulario del periodo.                                                                                                                                                                                          |
| Cartelera                                                                 | Eventos: los publica un promotor (o un docente o la dirección) y los importa el agregador desde Devpost          | El agregador sí, si se instala su cron (paso 7); **los propios de la escuela no** | Crear al menos una cuenta PROMOTOR y una de quien verifica (DOCENTE o DIRECTOR). Publicar 3 o 4 eventos reales antes de anunciar Convoca a los estudiantes, para que la cartelera no se vea vacía.                                                                                                             |
| Avisos (la campana)                                                       | Nada externo: se crean al decidir                                                                                | Sí                                                                                | —                                                                                                                                                                                                                                                                                                              |
| Correo a participantes sin cuenta y a quien publicó un evento rechazado   | SMTP                                                                                                             | **No**                                                                            | El mismo SMTP.                                                                                                                                                                                                                                                                                                 |
| Plazos de las firmas (días hábiles)                                       | Calendario de Lima, de lunes a viernes                                                                           | Sí, **sin feriados**                                                              | Ver «Importantes».                                                                                                                                                                                                                                                                                             |
| Respaldos                                                                 | Cron del host y `RESPALDO_DIR`                                                                                   | Sí, si se sigue el paso 7                                                         | Copiar `RESPALDO_DIR` a otra máquina (ver «Importantes»).                                                                                                                                                                                                                                                      |

## Bloqueantes

Sin esto, el lanzamiento real no funciona o no se debe hacer.

1. **Correo institucional.** _Por qué:_ sin correo, cada cuenta de estudiante o docente espera
   la aprobación del ADMIN y cada contraseña olvidada la restablece él; con cientos de
   estudiantes no escala. _Qué hacer:_ una cuenta `convoca@undac.edu.pe` (o similar) con
   verificación en dos pasos y contraseña de aplicación, configurada en `/admin/correo` y con
   la prueba enviada. _Tamaño:_ chico (depende de quien administra el correo de la UNDAC).
2. **Dominio con certificado válido.** _Por qué:_ con el certificado autofirmado, cada
   celular muestra «La conexión no es privada»: un estudiante no debería aprender a saltarse
   esa advertencia, y la app no se puede instalar. _Qué hacer:_ un subdominio
   (`convoca.undac.edu.pe`) apuntando al servidor, con el puerto 80 abierto, y
   `TLS_MODO=letsencrypt`. _Tamaño:_ chico (depende de la oficina de informática de la UNDAC).
3. **Padrón real.** _Por qué:_ solo quien está en el padrón puede crear su cuenta. _Qué
   hacer:_ el admin importa los cuadros de mérito del periodo vigente. _Tamaño:_ chico.
4. **Cuentas de docentes y tutores.** _Por qué:_ todo trámite con paso de tutoría o docente
   necesita elegir uno con rol vigente; sin ellos no se puede enviar. _Qué hacer:_ la lista de
   la dirección y el admin las crea. _Tamaño:_ chico.
5. **Periodos 26A y 26B con sus fechas reales.** _Por qué:_ los tableros cuentan por periodo;
   sin uno vigente quedan en cero con un aviso. _Qué hacer:_ cargarlos en `/admin/periodos`.
   _Tamaño:_ chico.
6. **Borrar la demo antes del lanzamiento.** _Por qué:_ sus cuentas tienen una contraseña
   compartida y sus datos son inventados. _Qué hacer:_ `make prod-down`, borrar los volúmenes
   `convoca-prod_*` (o servidor limpio) y desplegar con `CONVOCA_DEMO=false`. _Tamaño:_ chico.
7. **Aviso de privacidad.** _Por qué:_ Convoca guarda datos personales del padrón (nombres,
   correos, año de ingreso) y de los trámites; la Ley 29733 de Protección de Datos Personales
   pide informar para qué se usan y quién los trata. _Qué hacer:_ un texto aprobado por la
   UNDAC enlazado desde `/entrar` y `/registro`. _Tamaño:_ chico para el código; el texto lo
   decide la universidad.

## Importantes

Funciona sin esto, pero se nota pronto.

1. **Horarios y matrículas (clases que se pierden).** _Por qué:_ es lo que más ayuda a quien
   firma un permiso, y hoy no hay cómo cargarlos. _Qué hacer:_ importar la hoja del horario y
   las matrículas con un script; más adelante, una pantalla. Además, al pasar de periodo las
   matrículas viejas tienen que quedar `RETIRADA`: el cálculo usa todas las `ACTIVA`, sin
   mirar el periodo. _Tamaño:_ mediano.
2. **Constancias PDF y su worker.** _Por qué:_ el trámite aprobado no produce todavía un
   documento que el estudiante pueda mostrar a sus docentes; la tabla `constancias` existe
   pero nadie la llena. La regla del proyecto exige generarlas en un worker con cola en
   Redis, nunca dentro de una petición. _Tamaño:_ grande.
3. **Feriados.** _Por qué:_ los plazos cuentan días hábiles de lunes a viernes; un feriado
   cuenta como hábil y un paso opcional puede vencer antes de tiempo. _Qué hacer:_ una tabla
   de feriados que carga la dirección cada año (o la lista nacional fija más los de la
   UNDAC). _Tamaño:_ chico.
4. **El semestre del estudiante se queda viejo.** _Por qué:_ lo elige al registrarse y nadie
   lo cambia; al año, «Participación por semestre» se equivoca. _Qué hacer:_ al importar un
   cuadro de mérito (que ya dice «Primer Semestre», «Noveno Semestre»), actualizar el semestre
   de quienes ya tienen cuenta. _Tamaño:_ chico.
5. **Respaldo fuera del servidor.** _Por qué:_ un respaldo en el mismo disco no sirve si se
   pierde el disco. _Qué hacer:_ copiar `RESPALDO_DIR` cada noche a otra máquina o a un
   Drive institucional (rsync o rclone en el mismo cron). _Tamaño:_ chico.
6. **«Mis inscripciones» y perfil.** _Por qué:_ un estudiante se inscribe en un evento y
   solo lo vuelve a ver entrando al evento; tampoco puede cambiar su teléfono. _Qué hacer:_
   una lista en «Mis trámites» o en el Inicio, y una pantalla de perfil. _Tamaño:_ mediano.
7. **Presupuesto por periodo.** _Por qué:_ el tablero de dirección lo pide y no hay dónde
   cargarlo. _Qué hacer:_ un campo en el formulario del periodo. _Tamaño:_ chico.
8. **Quién se entera si se cae.** _Por qué:_ nadie recibe un aviso si la API deja de
   responder o el respaldo falla. _Qué hacer:_ un monitor externo gratuito contra
   `/api/salud` y que el cron del respaldo escriba a un correo si falla. _Tamaño:_ chico.

## Pueden esperar

1. **Barrido de huérfanos en MinIO.** _Por qué:_ una portada subida a un evento que no se
   publica, o un adjunto cuya transacción falló, queda en MinIO sin fila. Ocupa poco. _Qué
   hacer:_ una tarea que compare el bucket con `documentos` y `eventos` y borre lo viejo sin
   fila. _Tamaño:_ mediano.
2. **Logos en alta resolución.** _Por qué:_ alcanzan hasta 64 px en pantallas 3x; para las
   constancias en PDF o una portada harán falta originales mejores, sobre todo el de la
   EFPISC (187 px, texto fino en el anillo). _Qué hacer:_ pedir los vectoriales a la escuela.
   _Tamaño:_ chico.
3. **Ciclo de verano.** _Por qué:_ un periodo solo puede ser A o B; si la UNDAC abre un
   ciclo de verano no se puede cargar. _Qué hacer:_ admitir una tercera letra (por ejemplo
   `26V`). _Tamaño:_ chico.
4. **Selector de eventos del formulario.** _Por qué:_ trae solo la primera página de la
   cartelera; con muchos eventos hará falta buscar. _Tamaño:_ chico.
5. **Un worker para vencer pasos opcionales.** _Por qué:_ hoy lo hace un intervalo dentro de
   la API; con una sola instancia funciona. Conviene moverlo al worker de las constancias.
   _Tamaño:_ chico, una vez que exista el worker.
6. **Límite de peticiones en memoria.** _Por qué:_ obliga a una sola instancia de la API.
   Alcanza de sobra para una escuela. _Tamaño:_ mediano si algún día hace falta escalar.
7. **Etiquetas de eventos sin tildes.** _Por qué:_ se guardan normalizadas (sin tildes ni
   mayúsculas) y la web solo pone mayúscula a la primera letra: se lee «Mineria» aunque se
   escriba «Minería». _Qué hacer:_ guardar también cómo se escribió. _Tamaño:_ chico.

## Qué se probó para la demo

- `make demo-local`: `compose.prod.yml` en modo demo, igual que irá al servidor.
- El guion v1 completo pasa contra esa demo (`E2E_URL=https://localhost:8443
E2E_CONTRASENA=<DEMO_PASSWORD> npx playwright test -c e2e/playwright.config.ts v1.spec.ts`):
  el estudiante pide el permiso, la tutora observa marcando campos, el estudiante corrige,
  aprueban tutoría y dirección, el promotor publica un evento y dirección lo verifica. Sirve
  igual contra el servidor después de desplegar. **Escribe datos en la instalación**: después
  conviene volver a sembrarla desde cero.
- A mano, a 360 y 1280 px: cada pantalla de cada rol, inscribirse en un evento, padrón,
  cuentas y periodos del admin, y la franja de la demo en todas.
- `make prod-check` comprueba también el modo demo.
