# Progreso de la v1

Rama `v1`. Objetivo: que un estudiante, un docente y la direccion hagan el recorrido completo
desde el navegador. Fuera de alcance: PDF y constancias, colas de PDF, panel con graficos,
equipos, pagos, produccion y PWA offline.

| Fase | Estado    | Tests (API + agregador + compartido) |
| ---- | --------- | ------------------------------------ |
| 0    | cerrada   | 307 + 50 + 29                        |
| 1    | cerrada   | 353 + 50 + 29                        |
| 2    | pendiente |                                      |
| 3    | pendiente |                                      |
| 4    | pendiente |                                      |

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
