#!/usr/bin/env bash
# Corre EN EL SERVIDOR del grupo. Muestra la URL actual del tunel rapido de Cloudflare y, si
# cambio (cada vez que cloudflared arranca sale una nueva), la pone en WEB_URL_PUBLICA y
# recrea la API para que la tome. La URL tambien se ve con:
#
#   docker compose ... logs cloudflared | grep trycloudflare
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
cargar_env

url_tunel() {
  dc logs --no-log-prefix cloudflared 2>/dev/null |
    grep -oE 'https://[-a-z0-9]+\.trycloudflare\.com' | tail -1
}

url=""
for _ in $(seq 30); do
  url="$(url_tunel)"
  [[ -n "$url" ]] && break
  sleep 2
done
if [[ -z "$url" ]]; then
  echo "cloudflared no dio una URL en 60 s. Mira: docker compose ... logs cloudflared" >&2
  exit 1
fi

if [[ "$url" != "${WEB_URL_PUBLICA:-}" ]]; then
  sed -i "s#^WEB_URL_PUBLICA=.*#WEB_URL_PUBLICA=$url#" "$ENV_PROD"
  echo "WEB_URL_PUBLICA cambio a $url: recreando la API"
  dc up -d --wait api >/dev/null
fi

echo
echo "URL publica (tunel):  $url"
echo "Red local:            https://${SERVIDOR_NOMBRE}:${HTTPS_PUERTO}  (certificado autofirmado)"
