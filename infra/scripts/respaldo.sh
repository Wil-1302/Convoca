#!/usr/bin/env bash
# Respaldo de PostgreSQL (pg_dump en formato custom) desde el contenedor de docker compose.
# Uso: infra/scripts/respaldo.sh [directorio_destino]
# Conserva los ultimos $RETENCION_DIAS dias.
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DESTINO="${1:-$RAIZ/infra/respaldos}"
RETENCION_DIAS="${RETENCION_DIAS:-14}"

set -a
# shellcheck disable=SC1091
source "$RAIZ/.env"
set +a

mkdir -p "$DESTINO"
ARCHIVO="$DESTINO/convoca_$(date +%Y%m%d_%H%M%S).dump"

docker compose -f "$RAIZ/docker-compose.yml" exec -T postgres \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom > "$ARCHIVO"

echo "Respaldo creado: $ARCHIVO"
find "$DESTINO" -name 'convoca_*.dump' -mtime +"$RETENCION_DIAS" -delete
