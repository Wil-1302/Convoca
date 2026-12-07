#!/bin/sh
# Servicio certbot de compose.prod.yml. Solo trabaja con TLS_MODO=letsencrypt: obtiene el
# certificado de DOMINIO por el desafio HTTP (nginx sirve /.well-known/acme-challenge/ desde
# el volumen compartido) y lo renueva cada 12 horas. nginx detecta el cambio solo.
set -eu

if [ "${TLS_MODO:-}" != letsencrypt ]; then
  # Queda en espera en vez de terminar: `docker compose up --wait` toma como falla un
  # servicio que termina, y asi el modo se elige con una sola variable (TLS_MODO).
  echo "[certbot] TLS_MODO=${TLS_MODO:-} no usa Let's Encrypt: nada que hacer"
  exec sleep infinity
fi
: "${DOMINIO:?falta DOMINIO}"
: "${LETSENCRYPT_EMAIL:?falta LETSENCRYPT_EMAIL}"

PRUEBA=""
if [ "${LETSENCRYPT_PRUEBA:-false}" = true ]; then
  PRUEBA="--staging"
  echo "[certbot] LETSENCRYPT_PRUEBA=true: certificados de prueba (no confiables)"
fi
# nginx corre sin root (uid 101) y tiene que poder leer la clave.
DUENO="chown -R 101:101 /etc/letsencrypt/live /etc/letsencrypt/archive"

echo "[certbot] esperando a nginx..."
until wget -q -O /dev/null http://nginx:8080/nginx-salud; do sleep 5; done

if [ ! -f "/etc/letsencrypt/live/$DOMINIO/fullchain.pem" ]; then
  echo "[certbot] pidiendo certificado para $DOMINIO"
  # shellcheck disable=SC2086
  if ! certbot certonly --webroot -w /var/www/certbot -d "$DOMINIO" \
    --email "$LETSENCRYPT_EMAIL" --agree-tos --no-eff-email --non-interactive \
    $PRUEBA --deploy-hook "$DUENO"; then
    # Let's Encrypt limita los intentos fallidos: no reintentar enseguida.
    echo "[certbot] fallo. Revisa que $DOMINIO apunte a este servidor y que el puerto 80 llegue." >&2
    echo "[certbot] reintento en 1 hora" >&2
    sleep 3600
    exit 1
  fi
fi

while :; do
  certbot renew --quiet --webroot -w /var/www/certbot --deploy-hook "$DUENO" || true
  sleep 12h
done
