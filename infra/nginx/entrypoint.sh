#!/bin/sh
# Arranque de la imagen web. Valida la configuracion, elige el certificado y levanta nginx.
#
# TLS_MODO=letsencrypt  con dominio: certificado de Let's Encrypt (lo obtiene y renueva el
#                       servicio certbot). Mientras no exista, sirve uno autofirmado.
# TLS_MODO=autofirmado  sin dominio (solo IP o red del campus): certificado autofirmado para
#                       SERVIDOR_NOMBRE, generado la primera vez y guardado en un volumen.
#
# TUNEL_IP (opcional)   IP fija del contenedor cloudflared (compose.grupo.yml). Agrega un
#                       servidor HTTP en 8081 que solo le responde a esa IP: el tunel cifra
#                       hasta Cloudflare, asi que ahi X-Forwarded-Proto es https y la IP del
#                       cliente es la de CF-Connecting-IP. Cualquier otro origen recibe 403.
set -eu

falla() {
  echo "[nginx] $*" >&2
  exit 1
}

TLS_MODO="${TLS_MODO:-}"
HTTPS_PUERTO="${HTTPS_PUERTO:-443}"
case "$TLS_MODO" in
  letsencrypt)
    [ -n "${DOMINIO:-}" ] || falla "TLS_MODO=letsencrypt necesita DOMINIO"
    SERVIDOR_NOMBRE="$DOMINIO"
    ;;
  autofirmado)
    [ -n "${SERVIDOR_NOMBRE:-}" ] ||
      falla "TLS_MODO=autofirmado necesita SERVIDOR_NOMBRE (la IP o el nombre del servidor)"
    ;;
  *) falla "TLS_MODO debe ser letsencrypt o autofirmado (vale '$TLS_MODO')" ;;
esac
case "$SERVIDOR_NOMBRE" in
  COMPLETAR | *[!A-Za-z0-9.-]*) falla "nombre de servidor invalido: '$SERVIDOR_NOMBRE'" ;;
esac
TUNEL_IP="${TUNEL_IP:-}"
case "$TUNEL_IP" in
  '') ;;
  *[!0-9.]* | *.*.*.*.* | *..* | .* | *.) falla "TUNEL_IP debe ser una IPv4 (vale '$TUNEL_IP')" ;;
  *.*.*.*) ;;
  *) falla "TUNEL_IP debe ser una IPv4 (vale '$TUNEL_IP')" ;;
esac
case "$HTTPS_PUERTO" in
  '' | *[!0-9]*) falla "HTTPS_PUERTO debe ser un numero (vale '$HTTPS_PUERTO')" ;;
esac

CERTS=/etc/nginx/certs
AUTOFIRMADO="$CERTS/autofirmado"
LETSENCRYPT="/etc/letsencrypt/live/${DOMINIO:-sin-dominio}"

# Certificado autofirmado (10 anios) para SERVIDOR_NOMBRE. Se rehace si cambia el nombre.
asegurar_autofirmado() {
  if [ -f "$AUTOFIRMADO/fullchain.pem" ] && [ "$(cat "$AUTOFIRMADO/nombre" 2>/dev/null)" = "$SERVIDOR_NOMBRE" ]; then
    return
  fi
  mkdir -p "$AUTOFIRMADO"
  case "$SERVIDOR_NOMBRE" in
    *[!0-9.]* | '') san="DNS:$SERVIDOR_NOMBRE" ;;
    *) san="IP:$SERVIDOR_NOMBRE" ;;
  esac
  echo "[nginx] generando certificado autofirmado para $SERVIDOR_NOMBRE ($san)"
  openssl req -x509 -newkey rsa:2048 -nodes -days 3650 \
    -keyout "$AUTOFIRMADO/privkey.pem" -out "$AUTOFIRMADO/fullchain.pem" \
    -subj "/O=Convoca EFPISC UNDAC/CN=$SERVIDOR_NOMBRE" -addext "subjectAltName=$san" 2>/dev/null
  chmod 600 "$AUTOFIRMADO/privkey.pem"
  echo "$SERVIDOR_NOMBRE" >"$AUTOFIRMADO/nombre"
}

# Apunta $CERTS/actual al certificado que toca: el de Let's Encrypt si ya existe.
elegir_certificado() {
  if [ "$TLS_MODO" = letsencrypt ] && [ -r "$LETSENCRYPT/fullchain.pem" ] && [ -r "$LETSENCRYPT/privkey.pem" ]; then
    destino="$LETSENCRYPT"
  else
    asegurar_autofirmado
    destino="$AUTOFIRMADO"
  fi
  if [ "$(readlink "$CERTS/actual" 2>/dev/null)" != "$destino" ]; then
    ln -sfn "$destino" "$CERTS/actual"
    echo "[nginx] certificado: $destino"
  fi
}

huella() {
  cat "$CERTS/actual/fullchain.pem" 2>/dev/null | md5sum
}

elegir_certificado

# Cabeceras de seguridad. La CSP admite como imagenes las de los eventos importados: cada dominio
# de DOMINIOS_IMAGEN_EXTERNA (@convoca/compartido) tiene que estar aqui (un test lo comprueba).
# HSTS solo con un certificado de verdad: con el autofirmado
# obligaria a los navegadores a rechazar el sitio si algun dia cambia.
{
  echo 'add_header X-Content-Type-Options "nosniff" always;'
  echo 'add_header X-Frame-Options "DENY" always;'
  echo 'add_header Referrer-Policy "strict-origin-when-cross-origin" always;'
  echo 'add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;'
  echo "add_header Content-Security-Policy \"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://d112y698adiu2z.cloudfront.net; font-src 'self' data:; connect-src 'self'; object-src 'self' blob:; frame-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'\" always;"
  if [ "$TLS_MODO" = letsencrypt ]; then
    echo 'add_header Strict-Transport-Security "max-age=31536000" always;'
  fi
} >/etc/nginx/generado/cabeceras.inc

SUFIJO_HTTPS=""
[ "$HTTPS_PUERTO" = 443 ] || SUFIJO_HTTPS=":$HTTPS_PUERTO"
export SERVIDOR_NOMBRE SUFIJO_HTTPS
envsubst '${SERVIDOR_NOMBRE} ${SUFIJO_HTTPS}' </etc/nginx/convoca.conf.template \
  >/etc/nginx/generado/convoca.conf

# El servidor del tunel. Se compara $realip_remote_addr (la IP de la conexion, antes de que
# real_ip la cambie por la del cliente): solo cloudflared puede usar este puerto, y por eso
# solo de el se cree CF-Connecting-IP y se dice a la API que el cliente llego por HTTPS.
if [ -n "$TUNEL_IP" ]; then
  cat >/etc/nginx/generado/tunel.conf <<FIN
server {
    listen 8081;
    server_name _;

    set_real_ip_from $TUNEL_IP;
    real_ip_header CF-Connecting-IP;
    if (\$realip_remote_addr != "$TUNEL_IP") {
        return 403;
    }

    include /etc/nginx/convoca-sitio.inc;
}
FIN
  echo "[nginx] tunel: HTTP en 8081 solo para $TUNEL_IP"
else
  rm -f /etc/nginx/generado/tunel.conf
fi

nginx -t -q

# Cada minuto: si aparecio o se renovo el certificado de Let's Encrypt, recarga sin cortar.
(
  anterior="$(huella)"
  while sleep 60; do
    elegir_certificado
    actual="$(huella)"
    if [ "$actual" != "$anterior" ]; then
      echo "[nginx] el certificado cambio: recargando"
      nginx -s reload
      anterior="$actual"
    fi
  done
) &

exec nginx -g 'daemon off;'
