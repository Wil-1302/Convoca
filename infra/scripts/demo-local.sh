#!/usr/bin/env bash
# make demo-local: levanta en esta maquina la demo tal como ira al servidor (compose.prod.yml,
# CONVOCA_DEMO=true, TLS autofirmado), en un proyecto aparte con sus propios volumenes, y la
# deja corriendo. No toca el .env de desarrollo ni su base.
#
#   .env.demo           sus variables (se crea la primera vez, con secretos nuevos y permisos
#                       600; .gitignore lo excluye). La contrasena de las cuentas es su
#                       DEMO_PASSWORD.
#   DEMO_HTTPS (8443)   puerto HTTPS del host; DEMO_HTTP (8088) el HTTP, que redirige.
#   DEMO_HOST           con que nombre o IP se entra (va en el certificado y en los enlaces);
#                       por defecto la IP de esta maquina en la red local, para abrirla desde
#                       un celular en el mismo WiFi.
#
# Bajarla: make demo-local-down (conserva los datos) o con -v para borrarlos.
set -euo pipefail

export CONVOCA_PROYECTO=convoca-demo
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
export CONVOCA_ENV="$RAIZ/.env.demo"
source "$RAIZ/infra/scripts/comun.sh"

HTTP="${DEMO_HTTP:-8088}"
HTTPS="${DEMO_HTTPS:-8443}"
ip_local() { ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p'; }
HOST="${DEMO_HOST:-$(ip_local)}"
HOST="${HOST:-localhost}"

if [[ ! -f "$CONVOCA_ENV" ]]; then
  paso "Creando $CONVOCA_ENV (secretos nuevos)"
  "$RAIZ/infra/scripts/generar-secretos.sh" "$CONVOCA_ENV" >/dev/null
  sed -i \
    -e "s/^CONVOCA_DEMO=.*/CONVOCA_DEMO=true/" \
    -e "s/^CORREO_MODO=.*/CORREO_MODO=ninguno/" \
    -e "s/^SMTP_\(HOST\|USER\|PASSWORD\|REMITENTE\)=.*/SMTP_\1=/" \
    -e "s/^AGREGADOR_CONTACTO=.*/AGREGADOR_CONTACTO=demo@convoca.test/" \
    -e "s/^\(DIRECTOR\|ADMIN\)_\(EMAIL\|NOMBRES\|APELLIDOS\)=.*/\1_\2=/" \
    -e "s#^RESPALDO_DIR=.*#RESPALDO_DIR=$RAIZ/.respaldos-demo#" \
    -e "s/^CONVOCA_VERSION=.*/CONVOCA_VERSION=demo/" \
    "$CONVOCA_ENV"
fi
# El nombre y los puertos se ajustan en cada corrida (la IP del WiFi puede cambiar).
sed -i \
  -e "s/^SERVIDOR_NOMBRE=.*/SERVIDOR_NOMBRE=$HOST/" \
  -e "s/^HTTP_PUERTO=.*/HTTP_PUERTO=$HTTP/" \
  -e "s/^HTTPS_PUERTO=.*/HTTPS_PUERTO=$HTTPS/" \
  -e "s#^WEB_URL_PUBLICA=.*#WEB_URL_PUBLICA=https://$HOST:$HTTPS#" \
  "$CONVOCA_ENV"
verificar_env

paso "Construyendo y levantando (proyecto $CONVOCA_PROYECTO)"
dc build
# Si cambio el nombre o los puertos, compose recrea nginx y este rehace su certificado.
dc up -d --wait

"$RAIZ/infra/scripts/demo.sh"

echo
echo "Demo corriendo en https://$HOST:$HTTPS (y https://localhost:$HTTPS)."
echo "Certificado autofirmado: el navegador avisa la primera vez; acepta y sigue."
