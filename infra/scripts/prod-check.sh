#!/usr/bin/env bash
# make prod-check: levanta compose.prod.yml en local, en un proyecto aparte con secretos
# nuevos y volumenes propios, comprueba que Convoca funciona en modo produccion y lo baja
# todo al final (tambien si algo falla). No toca el .env de desarrollo ni sus contenedores.
#
# Comprueba: /api/salud, que la web carga (y sin React de desarrollo), la redireccion a
# HTTPS, la carga inicial y que el DIRECTOR inicial entra, que la API rechaza peticiones sin
# token, que la semilla de pruebas se niega a correr, que Postgres, Redis, MinIO y la API no
# son alcanzables desde el host, un respaldo restaurado sobre una base limpia y, al final,
# el modo demo (CONVOCA_DEMO=true): datos inventados, registro y padron cerrados, sin correos.
#
# Variables: PRODCHECK_HTTP (18080) y PRODCHECK_HTTPS (18443), puertos del host.
#            PRODCHECK_CONSERVAR=1 no baja nada al terminar (para inspeccionar).
set -euo pipefail

export CONVOCA_PROYECTO=convoca-prodcheck
TRABAJO="$(mktemp -d)"
export CONVOCA_ENV="$TRABAJO/env"
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"

HTTP="${PRODCHECK_HTTP:-18080}"
HTTPS="${PRODCHECK_HTTPS:-18443}"
URL="https://localhost:$HTTPS"
DIRECTOR_EMAIL=director.prodcheck@example.org
DIRECTOR_PASSWORD="$(openssl rand -hex 12)"
ADMIN_EMAIL=admin.prodcheck@example.org
ADMIN_PASSWORD="$(openssl rand -hex 12)"

fallas=0
bien() { printf '  \033[32mOK\033[0m    %s\n' "$*"; }
mal() {
  printf '  \033[31mFALLA\033[0m %s\n' "$*"
  fallas=$((fallas + 1))
}
comprobar() { # comprobar "descripcion" comando...
  local descripcion="$1"
  shift
  if "$@"; then bien "$descripcion"; else mal "$descripcion"; fi
}

limpiar() {
  local estado=$?
  if [[ "${PRODCHECK_CONSERVAR:-}" == 1 ]]; then
    echo "PRODCHECK_CONSERVAR=1: queda levantado (proyecto $CONVOCA_PROYECTO, env $CONVOCA_ENV)"
    return
  fi
  paso "Bajando todo (contenedores y volumenes de $CONVOCA_PROYECTO)"
  dc --profile tareas down -v --remove-orphans >/dev/null 2>&1 || true
  # Cada corrida reconstruye las imagenes: las de la corrida anterior quedan sin etiqueta
  # (1,6 GB cada una de herramientas). Se borran solo las de Convoca, como en desplegar.sh.
  docker image prune -f --filter label=convoca.proyecto=convoca >/dev/null 2>&1 || true
  rm -rf "$TRABAJO"
  exit "$estado"
}
trap limpiar EXIT

# --- Variables: las del ejemplo, con secretos nuevos ---------------------------------
"$RAIZ/infra/scripts/generar-secretos.sh" "$CONVOCA_ENV" >/dev/null
sed -i \
  -e "s/^SERVIDOR_NOMBRE=.*/SERVIDOR_NOMBRE=localhost/" \
  -e "s/^HTTP_PUERTO=.*/HTTP_PUERTO=$HTTP/" \
  -e "s/^HTTPS_PUERTO=.*/HTTPS_PUERTO=$HTTPS/" \
  -e "s#^WEB_URL_PUBLICA=.*#WEB_URL_PUBLICA=https://localhost:$HTTPS#" \
  -e "s/^DIRECTOR_EMAIL=.*/DIRECTOR_EMAIL=$DIRECTOR_EMAIL/" \
  -e "s/^DIRECTOR_NOMBRES=.*/DIRECTOR_NOMBRES=Directora/" \
  -e "s/^DIRECTOR_APELLIDOS=.*/DIRECTOR_APELLIDOS=De Prueba/" \
  -e "s/^ADMIN_EMAIL=.*/ADMIN_EMAIL=$ADMIN_EMAIL/" \
  -e "s/^ADMIN_NOMBRES=.*/ADMIN_NOMBRES=Admin/" \
  -e "s/^ADMIN_APELLIDOS=.*/ADMIN_APELLIDOS=De Prueba/" \
  -e "s#^RESPALDO_DIR=.*#RESPALDO_DIR=$TRABAJO/respaldos#" \
  -e "s/^CONVOCA_VERSION=.*/CONVOCA_VERSION=prodcheck/" \
  "$CONVOCA_ENV"
verificar_env

# Restos de una corrida anterior (p. ej. con PRODCHECK_CONSERVAR=1): sus volumenes tienen
# otras contrasenas y Postgres no se reinicializa sobre un volumen existente.
paso "Bajando restos de $CONVOCA_PROYECTO"
dc --profile tareas down -v --remove-orphans >/dev/null 2>&1 || true

paso "Construyendo imagenes"
dc --profile tareas build

paso "Levantando compose.prod.yml (proyecto $CONVOCA_PROYECTO)"
dc up -d --wait

# --- Peticiones -----------------------------------------------------------------------
# Las respuestas se guardan antes de buscar en ellas: `curl | grep -q` con pipefail puede
# fallar aunque el texto este (grep cierra el pipe y curl muere por SIGPIPE).
TOKEN=""
http_estado() { curl -sk -o /dev/null -w '%{http_code}' --max-time 10 "$@"; }
pedir() { curl -sk --max-time 10 "$@" || true; }
contiene() { grep -qE -- "$2" <<<"$1"; } # contiene "$texto" regex

login() { # login email contrasena
  pedir -H 'Content-Type: application/json' \
    -d "{\"email\":\"$1\",\"password\":\"$2\"}" "$URL/api/auth/login"
}
token_de() { sed -n 's/.*"accessToken":"\([^"]*\)".*/\1/p' <<<"$(login "$1" "$2")"; }
entra_director() {
  TOKEN="$(token_de "$DIRECTOR_EMAIL" "$DIRECTOR_PASSWORD")"
  [[ -n "$TOKEN" ]] &&
    contiene "$(pedir -H "Authorization: Bearer $TOKEN" "$URL/api/auth/yo")" '"rol":"DIRECTOR"'
}
entra_admin() {
  local token
  token="$(token_de "$ADMIN_EMAIL" "$ADMIN_PASSWORD")"
  [[ -n "$token" ]] &&
    contiene "$(pedir -H "Authorization: Bearer $token" "$URL/api/auth/yo")" '"ADMIN"'
}
contrasena_incorrecta_401() {
  [[ "$(http_estado -H 'Content-Type: application/json' \
    -d "{\"email\":\"$DIRECTOR_EMAIL\",\"password\":\"incorrecta-123\"}" \
    "$URL/api/auth/login")" == 401 ]]
}
# Vista previa al compartir: el DIRECTOR publica un evento (nace VERIFICADO) y se pide su
# ficha como el bot de WhatsApp y como una persona.
BOT_WHATSAPP='WhatsApp/2.24.25.78 A'
EVENTO_ID=""
publicar_evento() {
  local cuerpo='{"titulo":"Hackaton de prueba prod-check","tipo":"HACKATON","descripcion":"-","organizador":"EFPISC","modalidad":"VIRTUAL","fechaInicio":"2030-03-10T13:00:00Z","fechaFin":"2030-03-11T23:00:00Z","inscripcionCierra":"2030-03-01T04:59:59Z"}'
  EVENTO_ID="$(pedir -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
    -d "$cuerpo" "$URL/api/eventos" | sed -n 's/^{"data":{"id":\([0-9]*\),.*/\1/p')"
  [[ -n "$EVENTO_ID" ]]
}
vista_previa_bot() {
  local html
  html="$(pedir -A "$BOT_WHATSAPP" "$URL/eventos/$EVENTO_ID")"
  contiene "$html" '<meta property="og:title" content="Hackaton de prueba prod-check">' &&
    contiene "$html" 'og:description" content="Inscripciones hasta el ' &&
    contiene "$html" "og:image\" content=\"$URL/og-convoca.png\"" &&
    contiene "$html" "og:url\" content=\"$URL/eventos/$EVENTO_ID\"" &&
    ! contiene "$html" 'id="root"'
}
persona_recibe_app() {
  local h
  h="$(curl -sk -D - -o /dev/null -A 'Mozilla/5.0 (Linux; Android 14) Chrome/131' "$URL/eventos/$EVENTO_ID")"
  contiene "$(pedir -A 'Mozilla/5.0 (Linux; Android 14) Chrome/131' "$URL/eventos/$EVENTO_ID")" 'id="root"' &&
    grep -qi '^vary: User-Agent' <<<"$h"
}
imagen_generica() { [[ "$(http_estado "$URL/og-convoca.png")" == 200 ]]; }
se_instala() { # el manifiesto llega como JSON de manifiesto y sus iconos existen
  contiene "$(curl -sk -o /dev/null -w '%{content_type}' --max-time 10 "$URL/manifest.webmanifest")" \
    '^application/manifest\+json' &&
    contiene "$(pedir "$URL/manifest.webmanifest")" '"display": "standalone"' &&
    [[ "$(http_estado "$URL/icono-512.png")" == 200 && "$(http_estado "$URL/apple-touch-icon.png")" == 200 ]]
}
calendario_ics() {
  contiene "$(pedir "$URL/api/eventos/$EVENTO_ID/calendario.ics")" 'BEGIN:VEVENT'
}

salud_ok() {
  [[ "$(http_estado "$URL/api/salud")" == 200 ]] && contiene "$(pedir "$URL/api/salud")" '"estado":"ok"'
}
web_carga() { contiene "$(pedir "$URL/")" '<div id="root"></div>'; }
ruta_spa() { contiene "$(pedir "$URL/tramites/123")" 'id="root"'; }
asset_carga() { [[ -n "$ASSET" && "$(http_estado "$URL$ASSET")" == 200 ]]; }
sin_react_dev() { ! contiene "$(pedir "$URL$ASSET")" 'jsxDEV|act\(\.\.\.\)'; }
redirige_https() {
  contiene "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "http://localhost:$HTTP/eventos")" \
    "^301 https://localhost:$HTTPS/eventos$"
}
cabeceras_seguras() {
  local h
  h="$(curl -sIk "$URL/")"
  grep -qi '^content-security-policy:' <<<"$h" || return 1
  grep -qi '^x-content-type-options: nosniff' <<<"$h" && ! grep -qi '^server: nginx/' <<<"$h"
}
inicial_idempotente() {
  local salida
  salida="$(printf 'x\n' | dc run --rm -T herramientas npm run --silent db:inicial 2>&1)"
  contiene "$salida" 'DIRECTOR: ya existe' && contiene "$salida" 'ADMIN: ya existe'
}
semilla_se_niega() {
  local salida
  if salida="$(dc run --rm -T herramientas npx prisma db seed 2>&1)"; then return 1; fi
  contiene "$salida" 'no se ejecuta en produccion'
}
semilla_demo_se_niega() {
  local salida
  if salida="$(dc run --rm -T herramientas npx tsx --conditions=convoca-fuente prisma/seed-demo.ts 2>&1)"; then
    return 1
  fi
  contiene "$salida" 'CONVOCA_DEMO=true'
}
ajustes_demo() { contiene "$(pedir "$URL/api/ajustes")" "^\{\"data\":\{\"demo\":$1,\"correo\":false\}\}$"; }
# Sin correo en el panel: el registro con codigo no esta, el sin correo si (la cuenta queda
# pendiente) y «Olvidé mi contraseña» dice que se lo pidas a la administracion.
sin_correo_registro() {
  contiene "$(pedir -H 'Content-Type: application/json' -d '{"correo":"nadie@undac.edu.pe"}' \
    "$URL/api/auth/registro/sin-correo/verificar")" '"codigo":"FUERA_DEL_PADRON"'
}
sin_correo_recuperacion() {
  contiene "$(pedir -H 'Content-Type: application/json' -d '{"correo":"nadie@undac.edu.pe"}' \
    "$URL/api/auth/recuperacion/codigo")" '"codigo":"SIN_CORREO"'
}
no_root() { [[ "$(docker exec "$(dc ps -q "$1")" id -u)" != 0 ]]; }

# Puerto abierto desde el host: true si se puede conectar.
abierto() { timeout 3 bash -c "exec 3<>/dev/tcp/$1/$2" 2>/dev/null; }
ip_interna() {
  docker inspect -f "{{(index .NetworkSettings.Networks \"${CONVOCA_PROYECTO}_interna\").IPAddress}}" \
    "$(dc ps -q "$1")"
}
sin_puertos_publicados() {
  [[ -z "$(docker inspect -f '{{range $p, $b := .NetworkSettings.Ports}}{{if $b}}{{$p}} {{end}}{{end}}' "$(dc ps -q "$1")")" ]]
}
inalcanzable() { # servicio puerto: sin puertos en el host y sin respuesta en su IP interna
  local ip
  ip="$(ip_interna "$1")"
  [[ -n "$ip" ]] && sin_puertos_publicados "$1" && ! abierto "$ip" "$2"
}

paso "Carga inicial (catalogo, primer DIRECTOR y primer ADMIN)"
printf '%s\n' "$DIRECTOR_PASSWORD" "$ADMIN_PASSWORD" | dc run --rm -T herramientas npm run --silent db:inicial

paso "Comprobaciones"
ASSET="$(pedir "$URL/" | sed -n 's/.*src="\(\/assets\/[^"]*\.js\)".*/\1/p' | head -1)"
comprobar "/api/salud responde 200 con postgres, redis y minio ok" salud_ok
comprobar "la web carga (index.html con #root)" web_carga
comprobar "el JavaScript de la web carga (${ASSET:-sin asset})" asset_carga
comprobar "el bundle no trae React de desarrollo" sin_react_dev
comprobar "una ruta de la SPA devuelve index.html" ruta_spa
comprobar "HTTP redirige a HTTPS" redirige_https
comprobar "cabeceras de seguridad (CSP, nosniff) y sin version de nginx" cabeceras_seguras
comprobar "el DIRECTOR inicial entra y /yo dice DIRECTOR" entra_director
comprobar "el ADMIN inicial entra y /yo dice ADMIN" entra_admin
comprobar "el DIRECTOR publica un evento" publicar_evento
comprobar "el bot de WhatsApp recibe Open Graph de /eventos/:id (titulo, cierre, imagen)" vista_previa_bot
comprobar "una persona recibe la app en /eventos/:id (con Vary: User-Agent)" persona_recibe_app
comprobar "la imagen generica de vista previa existe" imagen_generica
comprobar "la app se puede instalar (manifiesto con su tipo e iconos)" se_instala
comprobar "el evento se descarga como .ics" calendario_ics
comprobar "una contrasena incorrecta da 401" contrasena_incorrecta_401
comprobar "la carga inicial es idempotente (no crea otro DIRECTOR ni otro ADMIN)" inicial_idempotente
comprobar "la API rechaza sin token: GET /api/solicitudes/mias da 401" \
  test "$(http_estado "$URL/api/solicitudes/mias")" = 401
comprobar "la API rechaza un token falso: GET /api/bandeja da 401" \
  test "$(http_estado -H 'Authorization: Bearer x.y.z' "$URL/api/bandeja")" = 401
comprobar "la semilla de pruebas se niega a correr en produccion" semilla_se_niega
comprobar "la semilla demo se niega a correr fuera de la demo" semilla_demo_se_niega
comprobar "/api/ajustes dice que no es la demo y que no hay correo" ajustes_demo false
comprobar "sin correo: la API arranca y el registro va por aprobacion" sin_correo_registro
comprobar "sin correo: «Olvidé mi contraseña» manda a la administracion" sin_correo_recuperacion
comprobar "postgres no es alcanzable desde el host (5432)" inalcanzable postgres 5432
comprobar "redis no es alcanzable desde el host (6379)" inalcanzable redis 6379
comprobar "minio no es alcanzable desde el host (9000)" inalcanzable minio 9000
comprobar "la API no es alcanzable desde el host (4000): solo via nginx" inalcanzable api 4000
comprobar "la API corre sin root" no_root api
comprobar "nginx corre sin root" no_root nginx
comprobar "una sola instancia de la API" test "$(dc ps -q api | wc -l)" = 1

# --- Respaldo y restauracion sobre una base limpia -------------------------------------
paso "Respaldo, base limpia y restauracion"
cargar_env
MARCA="prodcheck/$(openssl rand -hex 6).txt"
CONTENIDO="respaldo $(date -Is)"
mc_sh() { dc run --rm --no-deps -T --entrypoint /bin/sh minio-init -ec "
  mc alias set local http://minio:9000 \"\$MINIO_ROOT_USER\" \"\$MINIO_ROOT_PASSWORD\" >/dev/null; $1"; }
psql_c() { dc exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "$1"; }

mc_sh "echo '$CONTENIDO' | mc pipe local/$MINIO_BUCKET/$MARCA >/dev/null"
antes_usuarios="$(psql_c 'select count(*) from usuarios')"
antes_auditoria="$(psql_c 'select count(*) from auditoria')"
antes_tramites="$(psql_c 'select count(*) from tipos_tramite')"

"$RAIZ/infra/scripts/respaldo.sh" >/dev/null
respaldo="$(find "$RESPALDO_DIR" -mindepth 1 -maxdepth 1 -type d -name '20*' | sort | tail -1)"
comprobar "respaldo creado con dump, bucket y sumas ($respaldo)" \
  test -s "$respaldo/postgres.dump" -a -s "$respaldo/minio.tar.gz" -a -s "$respaldo/SHA256SUMS"

dc down -v >/dev/null 2>&1
dc up -d --wait >/dev/null 2>&1
comprobar "la base nueva esta limpia: el DIRECTOR no existe" \
  test "$(psql_c "select count(*) from usuarios")" = 0

"$RAIZ/infra/scripts/restaurar.sh" "$respaldo" --si >/dev/null
comprobar "restaurado: mismos usuarios, tramites y filas de auditoria" \
  test "$(psql_c 'select count(*) from usuarios')/$(psql_c 'select count(*) from tipos_tramite')/$(psql_c 'select count(*) from auditoria')" \
  = "$antes_usuarios/$antes_tramites/$antes_auditoria"
comprobar "restaurado: el archivo de MinIO volvio con el mismo contenido" \
  test "$(mc_sh "mc cat local/$MINIO_BUCKET/$MARCA")" = "$CONTENIDO"
comprobar "restaurado: el DIRECTOR entra de nuevo" entra_director
comprobar "restaurado: /api/salud ok" salud_ok

# --- Modo demo: la misma instalacion con CONVOCA_DEMO=true -----------------------------
paso "Modo demo (CONVOCA_DEMO=true, sin correos, datos inventados)"
DEMO_PASSWORD="$(sed -n 's/^DEMO_PASSWORD=//p' "$CONVOCA_ENV")"
sed -i \
  -e "s/^CONVOCA_DEMO=.*/CONVOCA_DEMO=true/" \
  -e "s/^CORREO_MODO=.*/CORREO_MODO=ninguno/" \
  "$CONVOCA_ENV"
# Las variables ya exportadas pisan el archivo al interpolar compose.prod.yml: se recargan.
cargar_env
dc up -d --wait >/dev/null 2>&1
"$RAIZ/infra/scripts/demo.sh" >/dev/null

demo_entra() { # cuenta rol
  local token
  token="$(token_de "$1@convoca.test" "$DEMO_PASSWORD")"
  [[ -n "$token" ]] && contiene "$(pedir -H "Authorization: Bearer $token" "$URL/api/auth/yo")" "\"$2\""
}
registro_cerrado() {
  contiene "$(pedir -H 'Content-Type: application/json' -d '{"correo":"alguien@undac.edu.pe"}' \
    "$URL/api/auth/registro/codigo")" '"codigo":"CERRADO_EN_DEMO"'
}
padron_cerrado() {
  local token
  token="$(token_de admin@convoca.test "$DEMO_PASSWORD")"
  contiene "$(pedir -H "Authorization: Bearer $token" -H 'Content-Type: application/json' \
    -d '{"filas":[{"apellidoPaterno":"Quispe","nombres":"Ana","anioIngreso":2024}]}' \
    "$URL/api/padron/importar")" '"codigo":"CERRADO_EN_DEMO"'
}
sin_datos_reales() {
  test "$(psql_c "select count(*) from usuarios where email like '%@undac.edu.pe'")/$(psql_c "select count(*) from padron_estudiantes where correo like '%@undac.edu.pe'")" = 0/0
}
comprobar "demo: /api/ajustes dice que es la demo (la web muestra la franja)" ajustes_demo true
comprobar "demo: la API arranca sin correos (CORREO_MODO=ninguno)" salud_ok
comprobar "demo: el estudiante entra con DEMO_PASSWORD" demo_entra estudiante ESTUDIANTE
comprobar "demo: el admin entra con DEMO_PASSWORD" demo_entra admin ADMIN
comprobar "demo: la contrasena del README no sirve" \
  test "$(http_estado -H 'Content-Type: application/json' \
    -d '{"email":"estudiante@convoca.test","password":"Convoca2026!"}' "$URL/api/auth/login")" = 401
comprobar "demo: el registro esta cerrado" registro_cerrado
comprobar "demo: no se carga un padron" padron_cerrado
comprobar "demo: ningun correo ni padron institucional (@undac.edu.pe)" sin_datos_reales
comprobar "demo: hay eventos y tramites inventados" \
  test "$(psql_c "select (select count(*) from eventos) > 10 and (select count(*) from solicitudes) > 20")" = t

echo
if ((fallas > 0)); then
  echo "prod-check: $fallas comprobaciones fallaron"
  exit 1
fi
echo "prod-check: todo bien"
