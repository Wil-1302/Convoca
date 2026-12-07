#!/usr/bin/env bash
# Respaldo completo de produccion: PostgreSQL (pg_dump, formato custom) y el bucket de MinIO
# (adjuntos y PDFs). Lo corre el cron del host cada dia (instalar-cron.sh).
#
# Uso: infra/scripts/respaldo.sh [carpeta]     (por defecto RESPALDO_DIR de .env.produccion)
#
# Cada respaldo es una carpeta <carpeta>/AAAAMMDD-HHMMSS con postgres.dump, minio.tar.gz y
# SHA256SUMS. Se escribe primero en una carpeta temporal y se renombra al terminar: una
# carpeta con nombre de fecha siempre es un respaldo completo. Se conservan los ultimos
# RESPALDO_DIAS (cuenta respaldos, no dias: si el cron falla un dia no se borra de mas).
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
cargar_env

BASE="${1:-${RESPALDO_DIR:?falta RESPALDO_DIR}}"
CONSERVAR="${RESPALDO_DIAS:-14}"
NOMBRE="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BASE"
TEMPORAL="$(mktemp -d "$BASE/.en-curso-XXXXXX")"
trap 'rm -rf "$TEMPORAL"' EXIT

paso "PostgreSQL: $POSTGRES_DB"
dc exec -T postgres pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom \
  >"$TEMPORAL/postgres.dump"
# Que el archivo se pueda leer de vuelta (no un dump cortado).
dc exec -T postgres pg_restore --list <"$TEMPORAL/postgres.dump" >/dev/null

paso "MinIO: bucket $MINIO_BUCKET"
mkdir -p "$TEMPORAL/minio"
# Un contenedor de mc en la red interna copia el bucket a la carpeta del host, con el
# usuario del host para que los archivos no queden de root.
dc run --rm --no-deps -T --user "$(id -u):$(id -g)" -v "$TEMPORAL/minio:/respaldo" \
  -e MC_CONFIG_DIR=/tmp/mc --entrypoint /bin/sh minio-init -ec '
    mc alias set local http://minio:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null
    mc mirror --quiet --overwrite "local/$MINIO_BUCKET" /respaldo/
  '
tar -czf "$TEMPORAL/minio.tar.gz" -C "$TEMPORAL" minio
objetos="$(find "$TEMPORAL/minio" -type f | wc -l)"
rm -rf "$TEMPORAL/minio"

(cd "$TEMPORAL" && sha256sum postgres.dump minio.tar.gz >SHA256SUMS)
chmod -R go-rwx "$TEMPORAL"
mv "$TEMPORAL" "$BASE/$NOMBRE"
trap - EXIT

echo "Respaldo: $BASE/$NOMBRE ($(du -sh "$BASE/$NOMBRE" | cut -f1), $objetos objetos de MinIO)"

# Rotacion: deja los ultimos $CONSERVAR.
mapfile -t viejos < <(find "$BASE" -mindepth 1 -maxdepth 1 -type d -name '20??????-??????' |
  sort | head -n "-$CONSERVAR")
for viejo in "${viejos[@]}"; do
  rm -rf "$viejo"
  echo "Rotado: $viejo"
done
