# Progreso de la v1

Rama `v1`. Objetivo: que un estudiante, un docente y la direccion hagan el recorrido completo
desde el navegador. Fuera de alcance: PDF y constancias, colas de PDF, panel con graficos,
equipos, pagos, produccion y PWA offline.

| Fase | Estado    | Tests (API + agregador + compartido) |
| ---- | --------- | ------------------------------------ |
| 0    | cerrada   | 307 + 50 + 29                        |
| 1    | pendiente |                                      |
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
