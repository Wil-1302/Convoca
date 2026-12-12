# Progreso de la v1

Rama `v1`. Objetivo: que un estudiante, un docente y la direccion hagan el recorrido completo
desde el navegador. Fuera de alcance: PDF y constancias, colas de PDF, panel con graficos,
equipos, pagos, produccion y PWA offline.

| Fase | Estado  | Tests (API + agregador + compartido) |
| ---- | ------- | ------------------------------------ |
| 0    | cerrada | 307 + 50 + 29                        |
| 1    | cerrada | 353 + 50 + 29                        |
| 2    | cerrada | 353 + 50 + 29 (+ 2 capturas e2e)     |
| 3    | cerrada | 361 + 50 + 29 (+ 2 capturas e2e)     |
| 4    | cerrada | 361 + 50 + 29 (+ 3 e2e)              |

## Fase 0 — Rescate y auditoria

Hecho:

- Rama `v1`; los cambios sin commitear quedaron en `Incorpora cambios sin revisar de Codex y
Gemini`.
- Revision completa en [revision-codex-gemini.md](revision-codex-gemini.md).
- Trigger de auditoria para `correlativos_solicitud` en una migracion nueva
  (`20261201210728_auditoria_correlativos`); el test de auditoria ya no la excluye.
- Lint y formato de la web en verde (2 errores de ESLint y 3 archivos sin formato).
- `AGENTS.md` y `GEMINI.md` son enlaces simbolicos a `CLAUDE.md`.
- Verificado: la semilla corre limpia sobre una base nueva y dos veces seguidas; `make dev`
  levanta API, web y el proxy `/api`.

Decisiones:

- ⚠️ No existe el commit "que cerro el modulo de solicitudes" despues de `754ed8a`: ese modulo
  estaba sin commitear. Se tomo `754ed8a` como ultimo commit de confianza y se reviso todo lo
  posterior.
- La web de Codex se conserva en el arbol hasta que la Fase 2 la reemplace.

## Fase 1 — Motor de aprobacion, clases afectadas y avisos

Hecho:

- `POST /api/solicitudes/:id/enviar`: BORRADOR -> ENVIADA, y OBSERVADA -> vuelve al paso que
  observo (valida el formulario completo otra vez).
- `POST /api/solicitudes/:id/decisiones` (`APROBAR | OBSERVAR | RECHAZAR`, comentario obligatorio
  para observar y rechazar, validado con `decisionSchema` de compartido). Una sola
  `transaccion()` con la fila bloqueada (`FOR UPDATE`): maquina de estados, fila en
  `aprobaciones` con `hashFirma` encadenado (`dominio/solicitudes/firma.ts`), estado, paso y
  `pasoIniciadoEn`, y avisos APP a participantes y a quien firma el paso siguiente.
- `GET /api/bandeja`: solicitudes cuyo paso actual me toca (TUTOR/DOCENTE solo si soy el
  `docenteResponsableId`), las que esperan hace mas primero; DIRECTOR ademas recibe los eventos
  PENDIENTES.
- Pasos opcionales: se notifican como cualquier otro; `vencerPasosOpcionales(ahora)` los omite
  (`OMITIDA`, firmada por el sistema con `aprobador_id` nulo) al vencer `diasLimite` en dias
  habiles de Lima. No hay worker todavia: la API la corre cada 15 min si
  `VENCER_PASOS_OPCIONALES=true`.
- Modulo `clases` (cuatro archivos) y cruce puro en `dominio/clases/cruce.ts`;
  `GET /api/solicitudes/:id/clases-afectadas` con rango fechaSalida–fechaRetorno (dias completos
  de Lima) o, si faltan, el del evento.
- Modulo `avisos`: `GET /api/avisos` (no leidos primero, con el conteo) y
  `POST /api/avisos/:id/leido`.
- El PATCH de solicitudes mezcla `datos` (borrador campo por campo; `null` o `""` borran).
- Migraciones `motor_aprobacion` y `motor_aprobacion_restricciones` (SQL propio, con
  `CREATE_ONLY`): columnas `pide_fechas`, `paso_iniciado_en`, `fecha_salida`, `fecha_retorno`,
  valor `OMITIDA`, `CHECK` de aprobador nulo solo en OMITIDA y de rango de fechas, y traslado de
  las fechas que vivian en `datos` a columnas.

Decisiones:

- Las fechas de salida y retorno pasan de `datos` a columnas (`pide_fechas` en el tipo):
  gobiernan el calculo de clases afectadas, y CLAUDE.md dice que lo que gobierna el flujo va en
  columnas.
- `diasLimite` se cuenta en dias habiles de Lima (lunes a viernes, sin feriados) desde que la
  solicitud llega al paso.
- El valor del enum es `OMITIDA` (femenino, como `APROBADA`, `OBSERVADA`, `RECHAZADA`).
- ⚠️ Al decidir: 404 si no ve la solicitud; si no le toca firmar, 409 `YA_DECIDIDA` cuando ya
  firmo antes en ella (decidir dos veces) y 403 en cualquier otro caso. Es la unica excepcion
  al orden 404 -> 403 -> 409: quien ya firmo si tenia permiso, lo que falla es el estado.
- ⚠️ Las clases afectadas se calculan al pedirlas y no se guardan en `clases_afectadas`; esa
  tabla se llenara cuando se generen las constancias (fuera de la v1).
- Dirección ve cualquier solicitud, pero sus clases afectadas solo si firma su cadena (403).

## Fase 2 — Base visual

Hecho:

- Skill `.claude/skills/convoca-ui/SKILL.md` (no hay skill `frontend-design` instalada).
- Dependencias aprobadas instaladas: en la web `react-router-dom`, `@tanstack/react-query`,
  `react-hook-form`, `@hookform/resolvers`, `motion`, `lucide-react`, las dos fuentes
  variables; en la raiz `@playwright/test`. Tailwind 4 ya estaba.
- Tokens en `@theme` de `apps/web/src/index.css` (en Tailwind 4 la configuracion vive en el
  CSS). Se borra la paleta por defecto entera: `blue-*`, `indigo-*` y el blanco puro no existen.
- Layout: navegacion inferior en movil y lateral en escritorio, campana de avisos en la barra.
- Sesion: access token en memoria; el refresh ya iba en cookie httpOnly y pasa de
  `SameSite=Lax` a `Strict`. ESLint prohibe `localStorage` y `sessionStorage` en la web. El
  proxy de Vite `/api` -> `:4000` ya existia.
- Cliente tipado (`api/endpoints.ts`) con los contratos de compartido y hooks de TanStack
  Query (`api/consultas.ts`). Se conserva el cliente de Codex (renovacion unica, errores
  tipados) sin la jerga de sus mensajes.
- Galeria `/ui` con todos los componentes en todos sus estados. Revisada con capturas a 375 y
  1280 px (`e2e/galeria.spec.ts`); se corrigio: la grilla de campos desbordaba a 375 px, el
  chip se estiraba, la hora de una firma se partia y el codigo del sello se salia del circulo.
- Infraestructura de Playwright: `make e2e` recrea `<base>_e2e`, la migra y la siembra, y
  levanta API (:4100) y web (:5174) contra ella. Nunca toca la base de desarrollo.
- `EventoResumen.fuente` (nombre de la fuente del agregador o null) para la marca de origen de
  TarjetaEvento; la semilla agrega un evento importado ficticio (example.org).
- Se borro la web de Codex marcada "revertir" (App.tsx, index.css, Marco, Feedback). Mientras
  tanto `/` muestra la pagina de "no existe": las pantallas llegan en la Fase 3.

Decisiones:

- (Corregido en "Ajustes a la v1") Prisma Studio deja React 19 en la raiz y la web usaba React 18;
  se resolvia con `resolve.dedupe` y `paths`. Ahora la web usa React 19 y no hace falta.
- Contraste: la tinta al 60 % da 4,49:1 sobre papel; se usa solo en iconos y el texto
  secundario va al 70 % como minimo. En EstadoChip el texto va en tinta y el color en el
  icono, el borde y el fondo.
- La franja de modalidad usa apoyo (presencial), pizarra (virtual) y ocre (hibrido), nunca el
  acento, y siempre va con el nombre de la modalidad en texto.

## Fase 3 — Pantallas de la v1

Hecho:

- Pantallas `/` (cartelera), `/eventos/:id`, `/eventos/nuevo`, `/tramites`, `/tramites/nuevo`,
  `/tramites/:id`, `/bandeja` y `/bandeja/:id`, cada una con esqueleto, estado vacio con
  ilustracion y accion, y errores en lenguaje humano. Detalle en [frontend.md](frontend.md).
- `FormularioDinamico.tsx` desde `esquemaCampos` con `construirEsquemaDatos` de compartido;
  guarda el borrador campo por campo, sube adjuntos, agrega compañeros si el tipo es grupal y
  envia o reenvia.
- Bandeja con los tres botones (comentario obligatorio para observar y rechazar, validado con
  `decisionSchema`); DIRECTOR tiene la pestaña "Eventos por verificar" (verificar, o no
  publicar con motivo).
- API, lo que las pantallas necesitaban:
  - Modulo `documentos`: `POST /api/solicitudes/:id/adjuntos?campo=&nombre=` (cuerpo crudo,
    PDF/PNG/JPG, 10 MB) y `GET /api/solicitudes/:id/adjuntos/:documentoId`.
  - Modulo `usuarios`: `GET /api/usuarios?rol=DOCENTE` (docentes y tutores vigentes, para el
    docente responsable) y `?rol=ESTUDIANTE&q=` (compañeros; minimo 2 letras, maximo 10).
  - Migracion `documentos_nombre_y_tipo`: `nombre_archivo`, `tipo_mime`, `tamano_bytes`.
  - `FichaEvento.inscrito` y `SolicitudResumen.pasoRol` (quien firma el paso actual).
  - Tests: `test/integracion/documentos.test.ts` (MinIO simulado en memoria).
- `docs/frontend.md` reescrito: describia la web de Codex, que ya no existe.

Decisiones:

- ⚠️ Los adjuntos se suben con `express.raw` (el archivo como cuerpo, nombre y campo en la
  query) en vez de multipart: multer seria una dependencia nueva sin aprobar. El objeto se sube
  a MinIO dentro de la transaccion; si esta falla despues queda un objeto huerfano, nunca una
  fila sin archivo.
- ⚠️ `GET /api/usuarios?rol=ESTUDIANTE` lo puede usar cualquier usuario con sesion (para armar
  su grupo): devuelve solo nombre y codigo de alumno, desde 2 letras y hasta 10 resultados.
- (Corregido en "Ajustes a la v1") "Pedir permiso" llevaba HACKATON y CONCURSO al tramite `HACKATON`
  y CONGRESO a `CONGRESO` con un mapeo en la web; ahora es dato de `tipos_tramite.tipos_evento`.
- `/tramites/nuevo?tipo=&evento=` retoma el BORRADOR propio del mismo tipo y evento si existe,
  para que volver a elegir el tramite desde el evento no cree borradores repetidos.
- El selector de evento del formulario lista los eventos vigentes de la cartelera (primera
  pagina) y siempre el ya elegido.
- Las clases afectadas que la API niega con 403 (direccion fuera de la cadena) no se muestran;
  no es un error para quien mira.

## Fase 4 — Guion de punta a punta

Hecho:

- `e2e/v1.spec.ts`: los siete pasos del guion a 375 px, con una captura por paso en
  `e2e/capturas/` (mas tres a 1280 px). Corre con `make e2e` contra `<base>_e2e`.
- Seccion "Probar la v1" en el README, con el guion y las cuentas.
- Lo que el guion y sus capturas destaparon, ya corregido:
  - Al volver a una solicitud observada, el evento y el docente aparecian sin elegir: la
    opcion elegida se quitaba y volvia a aparecer cuando cargaba la lista. Ahora va fija y
    primero, y el guion lo comprueba.
  - Un nombre de archivo largo ensanchaba el formulario mas que su tarjeta (`fieldset` con
    `min-width` automatico).
  - En la bandeja la linea decia "Enviaste la solicitud" a quien firma; ahora "<nombre> la
    envio".
  - La bandeja no traia lo que llegaba mientras estaba abierta: se refresca cada minuto.
  - El formulario repetia el nombre del tramite como titulo de seccion.

## Pendiente para la proxima sesion

- Constancias PDF y su cola en Redis (el worker), y llenar `clases_afectadas` al generarlas.
- Perfil y "Mis inscripciones" (no hay pantalla ni endpoint).
- El selector de evento del formulario solo trae la primera pagina de la cartelera; con muchos
  eventos hara falta buscarlos.
- Las etiquetas de eventos se guardan normalizadas (sin tildes ni mayusculas): en la web solo se
  capitaliza la primera letra.
- Un worker propio para `vencerPasosOpcionales` (hoy un intervalo en la API detras de
  `VENCER_PASOS_OPCIONALES`).
- Panel de direccion con graficos, equipos, pagos, produccion y PWA offline (fuera de la v1).

## Ajustes a la v1

1. Tramites aplicables como datos: `tipos_tramite.tipos_evento` (migracion
   `tramites_tipos_evento`, con `CHECK` de que un tramite que requiere evento tenga al menos un
   tipo). La ficha del evento trae `tramites` (los propios del tipo primero) y el boton "Hacer un
   tramite" los muestra; no queda ningun mapeo en la web. La API rechaza vincular un evento de
   un tipo al que el tramite no aplica (400 `EVENTO_NO_APLICA`) y el formulario solo ofrece esos
   eventos.
   - ⚠️ Asignacion: HACKATON ← hackaton y concurso; CONGRESO ← congreso, taller y feria;
     APOYO_ECONOMICO y JUSTIFICACION ← todos; VISITA_TECNICA, MOVILIDAD y PRACTICAS ← ninguno.
     Los nombres de HACKATON y CONGRESO se ampliaron para que se lean bien desde un concurso o
     una feria.
2. Una sola version de React: la web pasa a React 19.3 (react, react-dom y sus tipos) y se
   quitan `resolve.dedupe` de Vite y `paths` del tsconfig. Ninguna otra dependencia de la web
   necesito cambiar (router 7, TanStack Query 5, react-hook-form 7, motion, lucide ya admiten
   React 19). Verificado: `npm ls` muestra una sola version de react, react-dom y sus tipos; los
   sourcemaps del bundle y el prebundle de Vite en desarrollo resuelven todos a
   `node_modules/react` de la raiz; el e2e pasa.
   - ⚠️ Encontrado al revisar el bundle: `NODE_ENV=development` del `.env` raiz hace que
     `vite build` empaquete React de desarrollo. No afecta a la v1 (produccion esta fuera de
     alcance), pero el despliegue tendra que construir la web con `NODE_ENV=production`.
3. Test de triggers de auditoria: ya leia `pg_class`, pero la excepcion de
   `correlativos_solicitud` se habia escrito dentro del SQL sin motivo y nadie lo noto. Ahora
   las excepciones son una constante con su motivo (`_prisma_migrations`, `auditoria`,
   `tokens_refresh`) y el test lee todas las tablas de todos los esquemas que no son del sistema,
   incluidas las particionadas. Exige que el trigger este habilitado, sea AFTER ... FOR EACH ROW
   sobre INSERT, UPDATE y DELETE y llame a `registrar_auditoria`. Una excepcion que ya no existe
   o que ya tiene trigger hace fallar el test. Hay una autoprueba: dentro de una transaccion que
   se revierte, quita el trigger de correlativos y deshabilita el de plantillas, y comprueba que
   los detecta. Demostrado a mano: al hacer `DROP TRIGGER` en `convoca_test` el test falla con
   `correlativos_solicitud: sin trigger`, y pasa de nuevo al restaurarlo.
4. Adjuntos. Lo que fallaba, con su test:
   - El tipo solo se miraba en la cabecera: un texto o un ejecutable declarado como PDF se
     guardaba. Ahora se decide por los primeros bytes (`dominio/archivos.ts`) y si no coincide con
     el tipo declarado responde 415 `TIPO_NO_COINCIDE`; se guarda el tipo de los bytes.
   - Pasar de 10 MB respondia el 413 generico ("El cuerpo excede el limite"); ahora
     `ARCHIVO_DEMASIADO_GRANDE`, "El archivo pasa de 10 MB". Justo 10 MB pasa.
   - "Constancia de inscripción - Ñahui.pdf" ya ida y vuelta bien, pero la descarga no tenia
     `filename=` ASCII de respaldo y `filename*` no escapaba `'`, `(` y `)`. Los nombres se
     normalizan a NFC (macOS manda las tildes descompuestas) y se les quitan carpetas y
     caracteres de control. La descarga lleva `X-Content-Type-Options: nosniff`.
   - ⚠️ La firma tiene que estar al principio del archivo: un PDF con bytes antes de `%PDF-`
     (los lectores lo toleran) se rechaza, porque asi se arman los archivos que son dos cosas a
     la vez. Si algun escaner institucional genera PDFs asi, habra que revisarlo.
5. Busqueda de estudiantes con limite: `limitarPeticiones` (el middleware que ya existia) acepta
   ahora de quien contar (`clave`); `GET /api/usuarios?rol=ESTUDIANTE` usa un limite propio de
   30 por minuto **por usuario** (`limites.busqueda` en `crearApp`), aparte del general por IP.
   La lista de docentes no lo consume. La web espera 300 ms sin teclear antes de buscar y muestra
   el aviso si se pasa. Tests: 429 con `Retry-After` al pasar el limite, cuota propia de otro
   usuario desde la misma IP, docentes fuera de la cuota y 30 por defecto.
   - ⚠️ Por usuario y no por IP: en la universidad un laboratorio entero sale por la misma IP y
     se bloquearian entre ellos. 30 por minuto alcanza para armar un grupo con holgura; los
     contadores viven en memoria (como los demas limites) hasta que haya varias instancias.
6. CLAUDE.md documenta en "Seguridad" el orden de los errores de acceso (404 -> 403 -> 409) y su
   unica excepcion: 409 `YA_DECIDIDA` antes del 403 para quien ya firmo la solicitud.

## Padron de estudiantes y cuentas

- Registro de estudiantes solo desde el padron de la EFPISC, con codigo de 6 digitos al correo
  institucional (`/registro`); «Olvidé mi contraseña» para cualquier cuenta (`/recuperar`).
- `/admin/padron`: importar el PDF del cuadro de merito de e-UNDAC, la plantilla en Excel o un
  CSV con vista previa (cada fila clasificada y corregible antes de importar), agregar, editar
  y quitar uno o varios. `/admin/usuarios`: cuentas de personal y sus roles. Las dos en la
  galeria y en `e2e/padron.spec.ts`.
- Al crear una cuenta de personal sale un correo de bienvenida con un codigo de 24 horas para
  elegir la contraseña.
- `make prod-inicial` crea tambien la primera cuenta ADMIN (`ADMIN_*`).
- Base de desarrollo recreada con la semilla base y el padron real: 216 estudiantes importados
  (todos `PENDIENTE`, ninguna cuenta creada) y 4 con correo repetido fuera, para corregir desde
  la vista previa al volver a subir los PDF.
- ⚠️ La semilla y el e2e usan fechas relativas para la Hackaton Andina (el miercoles a 7 dias o
  mas), porque las fijas ya habian pasado.
- ⚠️ El codigo de bienvenida vale 24 horas (los demas, 15 minutos); los 5 intentos por codigo
  no cambian.
