#!/usr/bin/env bash
# Restaura un respaldo de respaldo.sh: REEMPLAZA la base y el bucket actuales.
#
# Uso: infra/scripts/restaurar.sh <carpeta-del-respaldo> [--si]
#
# Detiene nginx y la API, recrea la base vacia, carga el dump, deja el bucket igual al del
# respaldo (borra lo que no estaba) y vuelve a levantar todo. Las migraciones que el respaldo
# no tuviera se aplican solas al arrancar (prisma migrate deploy).
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
cargar_env

ORIGEN="${1:?uso: restaurar.sh <carpeta-del-respaldo> [--si]}"
ORIGEN="$(cd "$ORIGEN" && pwd)"
for archivo in postgres.dump minio.tar.gz SHA256SUMS; do
  [[ -f "$ORIGEN/$archivo" ]] || { echo "Falta $ORIGEN/$archivo" >&2; exit 1; }
done

paso "Verificando sumas"
(cd "$ORIGEN" && sha256sum --check --quiet SHA256SUMS)

if [[ "${2:-}" != --si ]]; then
  echo "Esto BORRA la base '$POSTGRES_DB' y el bucket '$MINIO_BUCKET' actuales y los reemplaza"
  read -r -p "por el respaldo $ORIGEN. Escribe RESTAURAR para seguir: " respuesta
  [[ "$respuesta" == RESTAURAR ]] || { echo "Cancelado."; exit 1; }
fi

paso "Deteniendo nginx y la API"
dc stop nginx api

paso "Levantando Postgres y MinIO"
dc up -d --wait postgres minio
dc up minio-init

paso "PostgreSQL: base nueva y carga del dump"
dc exec -T postgres psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres \
  -c "DROP DATABASE IF EXISTS \"$POSTGRES_DB\" WITH (FORCE)" \
  -c "CREATE DATABASE \"$POSTGRES_DB\""
# Los triggers (auditoria, solo insercion) estan en la seccion post-data del dump: se crean
# despues de cargar los datos, asi que la restauracion no genera filas de auditoria nuevas.
dc exec -T postgres pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  --no-owner --exit-on-error --single-transaction <"$ORIGEN/postgres.dump"

paso "MinIO: bucket $MINIO_BUCKET"
TEMPORAL="$(mktemp -d)"
trap 'rm -rf "$TEMPORAL"' EXIT
tar -xzf "$ORIGEN/minio.tar.gz" -C "$TEMPORAL"
dc run --rm --no-deps -T --user "$(id -u):$(id -g)" -v "$TEMPORAL/minio:/respaldo:ro" \
  -e MC_CONFIG_DIR=/tmp/mc --entrypoint /bin/sh minio-init -ec '
    mc alias set local http://minio:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null
    mc mirror --quiet --overwrite --remove /respaldo/ "local/$MINIO_BUCKET"
  '

paso "Levantando todo"
dc up -d --wait
echo "Restaurado desde $ORIGEN"
