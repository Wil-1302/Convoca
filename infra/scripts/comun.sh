# shellcheck shell=bash
# Funciones comunes de los scripts de produccion. Se incluye con:  source "$(dirname "$0")/comun.sh"
#
# CONVOCA_ENV       archivo de variables (por defecto .env.produccion en la raiz)
# CONVOCA_PROYECTO  nombre del proyecto de compose (por defecto el de compose.prod.yml);
#                   make prod-check usa otro para no tocar una instalacion real

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_PROD="${CONVOCA_ENV:-$RAIZ/.env.produccion}"

dc() {
  local proyecto=()
  [[ -n "${CONVOCA_PROYECTO:-}" ]] && proyecto=(-p "$CONVOCA_PROYECTO")
  docker compose -f "$RAIZ/compose.prod.yml" --env-file "$ENV_PROD" "${proyecto[@]}" "$@"
}

# Carga las variables al entorno del script (usuarios, nombres de base, etc.). Se lee como lo
# lee docker compose, sin ejecutarlo: un valor con espacios ("Meza Villanueva") no necesita
# comillas, y si las tiene se quitan.
cargar_env() {
  if [[ ! -f "$ENV_PROD" ]]; then
    echo "No existe $ENV_PROD. Crealo con infra/scripts/generar-secretos.sh" >&2
    exit 1
  fi
  local linea nombre valor
  while IFS= read -r linea || [[ -n "$linea" ]]; do
    [[ "$linea" =~ ^([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]] || continue
    nombre="${BASH_REMATCH[1]}"
    valor="${BASH_REMATCH[2]}"
    if [[ "$valor" =~ ^\"(.*)\"$ || "$valor" =~ ^\'(.*)\'$ ]]; then
      valor="${BASH_REMATCH[1]}"
    fi
    export "$nombre=$valor"
  done <"$ENV_PROD"
}

# Ningun GENERAR ni COMPLETAR puede llegar a produccion.
verificar_env() {
  cargar_env
  local pendientes
  pendientes="$(grep -nE '^[A-Z_]+=(GENERAR|COMPLETAR)$' "$ENV_PROD" || true)"
  if [[ -n "$pendientes" ]]; then
    echo "Faltan valores en $ENV_PROD:" >&2
    sed 's/^/  linea /' <<<"$pendientes" >&2
    exit 1
  fi
}

paso() { printf '\n==> %s\n' "$*"; }
