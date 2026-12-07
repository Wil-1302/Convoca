#!/usr/bin/env bash
# Instala las tareas programadas en el cron del host (necesita root: escribe /etc/cron.d).
#
# Uso: sudo infra/scripts/instalar-cron.sh [usuario]
#
#   - agregador: cada 6 horas (00:15, 06:15, 12:15, 18:15)
#   - respaldo:  cada dia a las 03:30 de Lima, convertidas a la hora del servidor
#
# Cron usa la hora local del servidor, que puede no ser la de Lima (UTC, por ejemplo). Peru no
# tiene horario de verano: las 03:30 de Lima son siempre las 08:30 UTC, y se convierten a la
# hora local al instalar. Si cambia la zona horaria del servidor, vuelve a correr este script.
#
# Las tareas corren como [usuario] (por defecto quien llamo a sudo), que debe poder usar
# docker. Los registros quedan en /var/log/convoca, rotados cada semana. Idempotente.
set -euo pipefail
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
USUARIO="${1:-${SUDO_USER:-}}"

[[ $EUID -eq 0 ]] || { echo "Correlo con sudo." >&2; exit 1; }
[[ -n "$USUARIO" ]] || { echo "Indica el usuario que corre las tareas." >&2; exit 1; }
id -nG "$USUARIO" | grep -qw docker || [[ "$USUARIO" == root ]] ||
  { echo "$USUARIO no esta en el grupo docker." >&2; exit 1; }

install -d -o "$USUARIO" -m 750 /var/log/convoca
cargar() { grep -E "^$1=" "$RAIZ/.env.produccion" | cut -d= -f2-; }
RESPALDO_DIR="$(cargar RESPALDO_DIR)"
install -d -o "$USUARIO" -m 700 "${RESPALDO_DIR:?falta RESPALDO_DIR en .env.produccion}"

# 03:30 en Lima = 08:30 UTC (UTC-5 fijo), expresado en la hora local del servidor.
read -r RESPALDO_H RESPALDO_M < <(date -d '08:30 UTC' '+%-H %-M')
ZONA="$(date +%Z) (UTC$(date +%:z))"
# Si el servidor tiene horario de verano, el desfase con Lima cambia dos veces al anio.
ANIO="$(date +%Y)"
if [[ "$(date -d "$ANIO-01-15 12:00 UTC" +%z)" != "$(date -d "$ANIO-07-15 12:00 UTC" +%z)" ]]; then
  echo "AVISO: la zona del servidor tiene horario de verano; el respaldo se correra una hora" >&2
  echo "antes o despues de las 03:30 de Lima parte del anio. Mejor: timedatectl set-timezone UTC" >&2
fi

DC="docker compose -f $RAIZ/compose.prod.yml --env-file $RAIZ/.env.produccion"
cat >/etc/cron.d/convoca <<FIN
# Tareas programadas de Convoca (instalar-cron.sh). Hora del servidor: $ZONA.
# El respaldo es a las 03:30 de Lima = $(printf '%02d:%02d' "$RESPALDO_H" "$RESPALDO_M") del servidor.
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
15 */6 * * * $USUARIO $DC run --rm agregador >>/var/log/convoca/agregador.log 2>&1
$RESPALDO_M $RESPALDO_H * * * $USUARIO $RAIZ/infra/scripts/respaldo.sh >>/var/log/convoca/respaldo.log 2>&1
FIN
chmod 644 /etc/cron.d/convoca

cat >/etc/logrotate.d/convoca <<'FIN'
/var/log/convoca/*.log {
  weekly
  rotate 8
  compress
  missingok
  notifempty
  copytruncate
}
FIN

echo "Instalado /etc/cron.d/convoca (usuario $USUARIO) y /etc/logrotate.d/convoca"
printf 'Respaldo diario: 03:30 de Lima = %02d:%02d hora del servidor, %s\n' \
  "$RESPALDO_H" "$RESPALDO_M" "$ZONA"
echo "Agregador: 00:15, 06:15, 12:15 y 18:15 hora del servidor"
