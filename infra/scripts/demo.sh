#!/usr/bin/env bash
# make prod-demo: carga los datos inventados de la demo en una instalacion levantada con
# compose.prod.yml (semilla base + semilla demo: cuentas de prueba, eventos, tramites en todos
# los estados, periodos y un padron inventado). Idempotente.
#
# Solo con CONVOCA_DEMO=true en el archivo de variables: fuera de la demo las semillas se
# niegan a correr. Las cuentas quedan con DEMO_PASSWORD, que no se escribe en ningun lado.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"

verificar_env
if [[ "${CONVOCA_DEMO:-}" != true ]]; then
  echo "CONVOCA_DEMO no es true en $ENV_PROD: la demo solo se carga en una instalacion demo." >&2
  exit 1
fi

paso "Semilla base y semilla demo (datos inventados)"
dc run --rm -T herramientas sh -ec '
  npx tsx --conditions=convoca-fuente prisma/seed.ts
  npx tsx --conditions=convoca-fuente prisma/seed-demo.ts'

echo
echo "Demo lista. Cuentas (contrasena: DEMO_PASSWORD de $ENV_PROD):"
for cuenta in estudiante tutor docente director decano promotor secretaria admin; do
  echo "  $cuenta@convoca.test"
done
