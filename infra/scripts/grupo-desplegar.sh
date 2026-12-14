#!/usr/bin/env bash
# Despliega Convoca (la demo o el piloto) en el servidor del grupo DESDE LA LAPTOP. Guia: docs/despliegue.md,
# "Piloto en el servidor del grupo".
#
#   1. Construye aqui las imagenes de Convoca (api, web, agregador, herramientas), etiquetadas
#      con el commit actual. El servidor no construye nada: tiene la RAM justa.
#   2. Las carga en el Docker del servidor por SSH (docker save | ssh docker load), solo las
#      que todavia no tiene.
#   3. Copia al servidor la configuracion y los scripts (nunca codigo, nunca .env ni datos).
#   4. Corre alla infra/scripts/grupo-servidor.sh: crea .env.produccion la primera vez, levanta
#      todo menos cloudflared (que nunca se reinicia: cambiaria la URL) y muestra las URL.
#
# Variables: GRUPO_SSH (will@192.168.254.23), GRUPO_LLAVE (~/.ssh/convoca_grupo),
# GRUPO_DIR (convoca, relativo al home del servidor).
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$RAIZ"
GRUPO_SSH="${GRUPO_SSH:-will@192.168.254.23}"
GRUPO_LLAVE="${GRUPO_LLAVE:-$HOME/.ssh/convoca_grupo}"
GRUPO_DIR="${GRUPO_DIR:-convoca}"

paso() { printf '\n==> %s\n' "$*"; }
remoto() { ssh -i "$GRUPO_LLAVE" -o BatchMode=yes -o LogLevel=ERROR "$GRUPO_SSH" "$@"; }

# La version es el commit: con cambios sin commitear la imagen no corresponderia a ninguno.
if [[ -n "$(git status --porcelain)" ]]; then
  echo "Hay cambios sin commitear: commitea antes de desplegar (la imagen lleva el commit)." >&2
  exit 1
fi
VERSION="$(git rev-parse --short=12 HEAD)"

paso "Construyendo las imagenes $VERSION"
declare -A OBJETIVO=([api]=api [web]=web [agregador]=agregador [herramientas]=herramientas)
IMAGENES=()
for nombre in api web agregador herramientas; do
  docker build -q --target "${OBJETIVO[$nombre]}" -t "convoca/$nombre:$VERSION" . >/dev/null
  IMAGENES+=("convoca/$nombre:$VERSION")
done
docker image ls --format '  {{.Repository}}:{{.Tag}}  {{.Size}}' | grep ":$VERSION " || true

paso "Cargando en el servidor las que le faltan"
# Por ID, no por etiqueta: un commit que no toca el codigo da la misma imagen, y entonces
# basta con etiquetarla alla en vez de volver a subir cientos de MB.
FALTAN=()
for imagen in "${IMAGENES[@]}"; do
  id="$(docker image inspect -f '{{.Id}}' "$imagen")"
  remoto "export DOCKER_HOST=unix:///run/user/\$(id -u)/docker.sock
    docker image inspect $id >/dev/null 2>&1 && docker tag $id $imagen" ||
    FALTAN+=("$imagen")
done
if ((${#FALTAN[@]})); then
  echo "  ${FALTAN[*]}"
  # Un solo tar: las capas comunes viajan una vez.
  docker save "${FALTAN[@]}" | gzip -1 |
    remoto "gunzip | DOCKER_HOST=unix:///run/user/\$(id -u)/docker.sock docker load -q"
else
  echo "  ya las tiene todas"
fi

paso "Copiando configuracion y scripts a ~/$GRUPO_DIR"
ARCHIVOS=(
  compose.prod.yml compose.grupo.yml .env.produccion.ejemplo
  infra/certbot/certbot.sh
  infra/scripts/comun.sh infra/scripts/generar-secretos.sh infra/scripts/demo.sh
  infra/scripts/grupo-servidor.sh infra/scripts/grupo-tunel.sh infra/scripts/grupo-correo.sh
)
tar -cf - "${ARCHIVOS[@]}" | remoto "mkdir -p ~/$GRUPO_DIR && tar -xf - -C ~/$GRUPO_DIR"

paso "Levantando en el servidor"
remoto "~/$GRUPO_DIR/infra/scripts/grupo-servidor.sh $VERSION"
