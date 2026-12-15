#!/usr/bin/env bash
# Crea el archivo de variables de produccion desde .env.produccion.ejemplo, reemplazando cada
# GENERAR por un secreto nuevo de openssl (hexadecimal: seguro dentro de URLs).
#
# Uso: infra/scripts/generar-secretos.sh [destino]     (por defecto .env.produccion)
#
# Nunca sobrescribe un archivo existente: perder los secretos de una instalacion en marcha
# deja la base y los adjuntos inaccesibles. Para rotar un secreto, ver docs/despliegue.md.
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
EJEMPLO="$RAIZ/.env.produccion.ejemplo"
DESTINO="${1:-$RAIZ/.env.produccion}"

command -v openssl >/dev/null || {
  echo "Falta openssl (apt install openssl)" >&2
  exit 1
}
if [[ -e "$DESTINO" ]]; then
  echo "$DESTINO ya existe: no lo sobrescribo. Borralo a mano si de verdad quieres otro." >&2
  exit 1
fi

umask 077
while IFS= read -r linea; do
  if [[ "$linea" =~ ^([A-Z_]+)=GENERAR$ ]]; then
    nombre="${BASH_REMATCH[1]}"
    # 32 bytes (256 bits); el JWT lleva 48 (la API exige al menos 32 caracteres).
    if [[ "$nombre" == DEMO_PASSWORD ]]; then
      # La escribe una persona: 16 letras y cifras (unos 95 bits), sin simbolos que confundan.
      printf '%s=%s\n' "$nombre" "$(openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | cut -c1-16)"
    elif [[ "$nombre" == CORREO_CLAVE ]]; then
      # La clave AES-256 del correo: exactamente 32 bytes en base64.
      printf '%s=%s\n' "$nombre" "$(openssl rand -base64 32)"
    elif [[ "$nombre" == JWT_SECRET ]]; then
      printf '%s=%s\n' "$nombre" "$(openssl rand -hex 48)"
    else
      printf '%s=%s\n' "$nombre" "$(openssl rand -hex 32)"
    fi
  else
    printf '%s\n' "$linea"
  fi
done <"$EJEMPLO" >"$DESTINO"
chmod 600 "$DESTINO"

echo "Creado $DESTINO (permisos 600) con secretos nuevos."
pendientes="$(grep -n '=COMPLETAR$' "$DESTINO" | cut -d= -f1 || true)"
if [[ -n "$pendientes" ]]; then
  echo "Completa a mano estas variables:"
  sed 's/^/  linea /' <<<"$pendientes"
fi
