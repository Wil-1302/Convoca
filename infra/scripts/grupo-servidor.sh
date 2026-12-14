#!/usr/bin/env bash
# Corre EN EL SERVIDOR del grupo (lo llama grupo-desplegar.sh desde la laptop):
#
#   grupo-servidor.sh <version>
#
# - La primera vez crea .env.produccion con secretos nuevos (generar-secretos.sh), en modo
#   demo, y despues de levantar carga la semilla demo (datos inventados).
# - Deja la version de las imagenes en CONVOCA_VERSION y levanta todo con compose.grupo.yml.
# - Muestra la URL del tunel y la de la red local (grupo-tunel.sh).
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"

VERSION="${1:?uso: grupo-servidor.sh <version de las imagenes>}"
IP_LOCAL="$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p')"
PUERTO=8180

# Docker sin root arranca con el usuario: que vuelva solo tras un reinicio (linger ya esta).
if command -v systemctl >/dev/null && ! systemctl --user -q is-enabled docker 2>/dev/null; then
  systemctl --user enable docker >/dev/null 2>&1 &&
    echo "Docker del usuario habilitado al arranque" || true
fi

nuevo=false
if [[ ! -f "$ENV_PROD" ]]; then
  paso "Creando $ENV_PROD (secretos nuevos, modo demo)"
  "$RAIZ/infra/scripts/generar-secretos.sh" "$ENV_PROD" >/dev/null
  sed -i \
    -e "s/^TLS_MODO=.*/TLS_MODO=autofirmado/" \
    -e "s/^SERVIDOR_NOMBRE=.*/SERVIDOR_NOMBRE=$IP_LOCAL/" \
    -e "s/^HTTPS_PUERTO=.*/HTTPS_PUERTO=$PUERTO/" \
    -e "s/^CONVOCA_DEMO=.*/CONVOCA_DEMO=true/" \
    -e "s/^CORREO_MODO=.*/CORREO_MODO=ninguno/" \
    -e "s/^SMTP_\(HOST\|USER\|PASSWORD\|REMITENTE\)=.*/SMTP_\1=/" \
    -e "s#^WEB_URL_PUBLICA=.*#WEB_URL_PUBLICA=https://$IP_LOCAL:$PUERTO#" \
    -e "s/^AGREGADOR_CONTACTO=.*/AGREGADOR_CONTACTO=demo@convoca.test/" \
    -e "s/^\(DIRECTOR\|ADMIN\)_\(EMAIL\|NOMBRES\|APELLIDOS\)=.*/\1_\2=/" \
    -e "s#^RESPALDO_DIR=.*#RESPALDO_DIR=$RAIZ/respaldos#" \
    "$ENV_PROD"
  printf '\n# compose.grupo.yml va encima de compose.prod.yml (lo lee infra/scripts/comun.sh).\nCONVOCA_COMPOSE_EXTRA=compose.grupo.yml\n' >>"$ENV_PROD"
  nuevo=true
fi
sed -i "s/^CONVOCA_VERSION=.*/CONVOCA_VERSION=$VERSION/" "$ENV_PROD"
verificar_env
if [[ "${CONVOCA_DEMO:-}" != true ]]; then
  echo "Este servidor solo lleva la demo: CONVOCA_DEMO tiene que ser true." >&2
  exit 1
fi

paso "Levantando la version $VERSION"
dc pull -q postgres redis minio minio-init cloudflared
dc up -d --wait --remove-orphans

if [[ "$nuevo" == true ]]; then
  "$RAIZ/infra/scripts/demo.sh"
fi

"$RAIZ/infra/scripts/grupo-tunel.sh"
