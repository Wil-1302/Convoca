#!/usr/bin/env bash
# Corre EN EL SERVIDOR del grupo, en una terminal: configura el correo que envia los codigos
# (Gmail, smtp.gmail.com:587). Pregunta la cuenta y su contrasena de aplicacion sin mostrarlas
# y las escribe en .env.produccion; nada queda en el historial ni en la pantalla. Desde la
# laptop:
#
#   ssh -t -i ~/.ssh/convoca_grupo will@192.168.254.23 '~/convoca/infra/scripts/grupo-correo.sh'
#
# La contrasena de aplicacion se crea en la cuenta de Google (Seguridad > Verificacion en dos
# pasos > Contrasenas de aplicaciones); no es la contrasena normal. La API toma los valores
# la proxima vez que se recrea (grupo-servidor.sh).
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"

[[ -f "$ENV_PROD" ]] || { echo "No existe $ENV_PROD" >&2; exit 1; }
[[ -t 0 ]] || { echo "Correlo en una terminal (ssh -t): pregunta sin mostrar." >&2; exit 1; }

pedir() { # pedir <pregunta> -> la respuesta, sin eco
  local valor
  read -rsp "$1: " valor
  printf '\n' >&2
  printf '%s' "$valor"
}

cuenta="$(pedir 'Cuenta de Gmail que envia los codigos (no se muestra)')"
cuenta="${cuenta//[[:space:]]/}"
if [[ ! "$cuenta" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]]; then
  echo "Eso no parece un correo. No se cambio nada." >&2
  exit 1
fi
clave="$(pedir 'Contrasena de aplicacion (16 letras; no se muestra)')"
clave="${clave//[[:space:]]/}" # Google la muestra en grupos de cuatro
repetida="$(pedir 'Repitela')"
repetida="${repetida//[[:space:]]/}"
if [[ "$clave" != "$repetida" ]]; then
  echo "No coinciden. No se cambio nada." >&2
  exit 1
fi
if [[ ! "$clave" =~ ^[A-Za-z0-9]{16}$ ]]; then
  echo "Una contrasena de aplicacion de Google tiene 16 letras. No se cambio nada." >&2
  exit 1
fi
echo
echo "El agregador pone un correo de contacto en cada peticion a los sitios de donde trae"
echo "eventos (el User-Agent), para que puedan avisar si algo les molesta."
read -rp "Correo de contacto del agregador [Enter: la misma cuenta]: " contacto
contacto="${contacto:-$cuenta}"

# Reemplaza o agrega cada variable sin pasar los valores por la linea de comandos (ps) y sin
# cambiar el archivo de lugar (conserva dueño y permisos).
temporal="$(mktemp)"
trap 'rm -f "$temporal"' EXIT
SMTP_HOST=smtp.gmail.com SMTP_PORT=587 SMTP_SECURE=false SMTP_USER="$cuenta" \
  SMTP_PASSWORD="$clave" SMTP_REMITENTE="Convoca EFPISC <$cuenta>" AGREGADOR_CONTACTO="$contacto" \
  awk '
    BEGIN { n = split("SMTP_HOST SMTP_PORT SMTP_SECURE SMTP_USER SMTP_PASSWORD SMTP_REMITENTE AGREGADOR_CONTACTO", claves, " ") }
    {
      for (i = 1; i <= n; i++) if (index($0, claves[i] "=") == 1) { print claves[i] "=" ENVIRON[claves[i]]; hecho[i] = 1; next }
      print
    }
    END { for (i = 1; i <= n; i++) if (!hecho[i]) print claves[i] "=" ENVIRON[claves[i]] }
  ' "$ENV_PROD" >"$temporal"
cat "$temporal" >"$ENV_PROD"
echo
echo "Listo: correo configurado en $ENV_PROD (smtp.gmail.com:587)."
