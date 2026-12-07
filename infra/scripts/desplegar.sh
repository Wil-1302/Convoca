#!/usr/bin/env bash
# Despliega (o actualiza) Convoca con el codigo de esta carpeta.
#
# Uso: infra/scripts/desplegar.sh
#
# 1. Verifica .env.produccion.  2. Si ya hay una instalacion corriendo, la respalda.
# 3. Construye las imagenes.    4. Levanta todo: las migraciones corren antes que la API.
# 5. Comprueba /api/salud a traves de nginx.
# 6. Si todo salio bien, borra las imagenes viejas de Convoca (la de herramientas pesa 1,4 GB
#    y se acumularia una por despliegue). Si algo falla, no borra nada.
#
# Traer el codigo nuevo (git pull, o copiarlo) es un paso previo y aparte: este script
# despliega lo que hay en la carpeta, para que siempre se sepa que version corre.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
verificar_env

if [[ -n "$(dc ps -q postgres 2>/dev/null)" ]]; then
  paso "Respaldo previo"
  "$RAIZ/infra/scripts/respaldo.sh"
fi

paso "Construyendo imagenes ($(git -C "$RAIZ" describe --always --dirty 2>/dev/null || echo 'sin git'))"
# --profile tareas: tambien el agregador y herramientas, que no arrancan con `up` pero el
# cron y make prod-inicial usan su imagen. Sin esto el agregador quedaria en la version vieja.
dc --profile tareas build

paso "Levantando"
dc up -d --wait --remove-orphans

paso "Comprobando"
puerto="${HTTPS_PUERTO:-443}"
if curl -fsSk --max-time 10 "https://localhost:$puerto/api/salud" >/dev/null; then
  echo "Convoca responde en https://${DOMINIO:-$SERVIDOR_NOMBRE}$([[ $puerto == 443 ]] || echo ":$puerto")/"
else
  echo "La API no responde sana a traves de nginx. Revisa: make prod-logs" >&2
  exit 1
fi

paso "Borrando imagenes viejas"
# Al reconstruir con la misma etiqueta, la imagen anterior queda sin nombre (<none>). Solo se
# tocan las de Convoca (LABEL convoca.proyecto del Dockerfile), nunca otras del servidor.
docker image prune -f --filter label=convoca.proyecto=convoca | tail -1
# Y las de otra CONVOCA_VERSION (un despliegue anterior con otra etiqueta).
version="${CONVOCA_VERSION:-local}"
mapfile -t otras < <(docker image ls --filter label=convoca.proyecto=convoca \
  --format '{{.Repository}}:{{.Tag}}' | grep -v ':<none>$' | grep -v ":$version$" || true)
for imagen in "${otras[@]}"; do
  docker image rm "$imagen" >/dev/null 2>&1 && echo "Borrada: $imagen" ||
    echo "No se pudo borrar $imagen (la usa un contenedor)"
done
