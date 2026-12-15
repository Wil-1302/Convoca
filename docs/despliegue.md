# Despliegue de Convoca en produccion

Guia para seguir por SSH en el servidor, desde una maquina Linux recien instalada hasta el
primer respaldo. Todo corre en Docker con `compose.prod.yml`; en el servidor no hace falta
Node, ni Postgres, ni nginx instalados aparte.

Antes de llevarlo al servidor se puede probar todo en local con `make prod-check` (ver al
final).

## Que se levanta

| Servicio       | Que hace                                                               | Puertos en el host |
| -------------- | ---------------------------------------------------------------------- | ------------------ |
| `nginx`        | Sirve la web (estaticos) y hace de proxy a la API. TLS.                | 80 y 443           |
| `api`          | API Express. **Una sola instancia** (limite de peticiones en memoria). | ninguno            |
| `migraciones`  | `prisma migrate deploy` y termina; la API espera a que acabe bien.     | ninguno            |
| `postgres`     | PostgreSQL 16                                                          | ninguno            |
| `redis`        | Redis 7 (cola de PDFs cuando exista el worker)                         | ninguno            |
| `minio`        | Adjuntos y PDFs                                                        | ninguno            |
| `minio-init`   | Crea el bucket y el usuario de la app en MinIO, y termina              | ninguno            |
| `certbot`      | Obtiene y renueva el certificado (solo modo `letsencrypt`)             | ninguno            |
| `agregador`    | Importa convocatorias externas. Tarea: la dispara el cron del host     | ninguno            |
| `herramientas` | Carga inicial y otras tareas de una vez (CLI de Prisma)                | ninguno            |

Postgres, Redis, MinIO y la API estan en una red interna sin salida a internet y sin acceso
desde el host. Los datos viven en volumenes con nombre (`convoca-prod_postgres_datos`,
`convoca-prod_minio_datos`, ...): `docker compose down` no los borra; `down -v` si.

### Tareas programadas: cron del host

El agregador (cada 6 horas) y el respaldo diario corren desde el cron del **host**, no desde un
contenedor con cron propio:

- El respaldo necesita el host de todos modos (escribe en una carpeta del host y llama a
  `docker compose exec`); un contenedor con cron tendria que montar el socket de Docker, que
  equivale a dar root del servidor a ese contenedor.
- `docker compose run --rm agregador` levanta un contenedor nuevo con la imagen actual cada
  vez: despues de un despliegue usa el codigo nuevo sin reiniciar nada, y no hay un proceso
  ocioso ocupando memoria entre corridas.
- Sus registros quedan en `/var/log/convoca/` con logrotate, donde se miran con `tail`.

## Requisitos del servidor

- Linux de 64 bits (x86_64 o arm64). La guia usa Ubuntu 24.04 o Debian 12/13.
- 2 nucleos, **4 GB de RAM** (la primera construccion de las imagenes es lo que mas pide) y
  20 GB libres, mas lo que ocupen los adjuntos y los respaldos.
- **Docker Engine 28 o superior** con el plugin Compose v2. La red interna usa una opcion de
  Docker 28 (`inhibit_ipv4`) para que ni el propio host llegue a la base.
- Acceso de salida a internet (descargar imagenes y paquetes, y el agregador).
- Para el modo `letsencrypt`: un dominio que apunte a la IP publica del servidor y los
  puertos 80 y 443 abiertos desde internet. Sin eso, modo `autofirmado`.

## 1. Instalar Docker

Con un usuario con `sudo` (no root):

```bash
sudo apt update && sudo apt install -y ca-certificates curl git openssl make
# Repositorio oficial de Docker (Ubuntu; en Debian cambia "ubuntu" por "debian")
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
  https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" |
  sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker

# Usar docker sin sudo (cerrar la sesion SSH y volver a entrar despues)
sudo usermod -aG docker "$USER"
```

Comprobar, ya en la sesion nueva:

```bash
docker version --format '{{.Server.Version}}'   # 28.x o mas
docker compose version                           # v2 o mas
docker run --rm hello-world
```

No instales el `docker.io` de los repositorios de la distribucion: suele ser una version
anterior a la 28.

## 2. Cortafuegos

Solo 22 (SSH), 80 y 443. Con `ufw`:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

Ojo: los puertos que publica Docker no pasan por las reglas de `ufw`. Aqui no importa porque
el unico contenedor que publica puertos es nginx (80 y 443), pero no agregues `ports:` a otro
servicio de `compose.prod.yml` creyendo que `ufw` lo va a tapar.

## 3. Traer el codigo

```bash
sudo mkdir -p /opt/convoca && sudo chown "$USER": /opt/convoca
git clone <url-del-repositorio> /opt/convoca
cd /opt/convoca
git checkout main            # o la etiqueta de la version a desplegar
```

Todos los comandos que siguen se corren desde `/opt/convoca`.

## 4. Variables y secretos

```bash
make prod-secretos           # crea .env.produccion (permisos 600) con secretos nuevos de openssl
nano .env.produccion         # completa lo marcado con COMPLETAR
```

Cada variable esta explicada en `.env.produccion.ejemplo`. Las que se completan a mano:

- **Modo TLS**, una de dos:
  - Con dominio: `TLS_MODO=letsencrypt`, `DOMINIO=convoca.undac.edu.pe` (ejemplo),
    `LETSENCRYPT_EMAIL` (avisos de vencimiento). `SERVIDOR_NOMBRE` puede quedar en
    `COMPLETAR`: en este modo se usa `DOMINIO`.
  - Sin dominio: `TLS_MODO=autofirmado` y `SERVIDOR_NOMBRE` con la IP (`10.10.4.20`) o el
    nombre con el que se entra. El navegador mostrara una advertencia la primera vez; el
    trafico va cifrado igual.
- `DIRECTOR_EMAIL`, `DIRECTOR_NOMBRES`, `DIRECTOR_APELLIDOS`: el primer DIRECTOR (paso 6).
- `ADMIN_EMAIL`, `ADMIN_NOMBRES`, `ADMIN_APELLIDOS`: la primera cuenta ADMIN (paso 6), la que
  carga el padrón y crea al resto del personal. Puede ser el mismo correo que el del DIRECTOR:
  entonces es una sola cuenta con los dos roles.
- `CORREO_CLAVE`: 32 bytes en base64 (`openssl rand -base64 32`; `generar-secretos.sh` ya la
  pone). Cifra la contraseña de aplicación del correo guardada desde el panel. Vive solo en
  `.env.produccion`: si se pierde, hay que volver a escribir esa contraseña en `/admin/correo`.
- **El correo no va en este archivo.** La API arranca sin correo. Lo configura el ADMIN en
  `/admin/correo` (ver «Correo desde el panel»).

### Correo desde el panel

En `/admin/correo` el ADMIN escribe el servidor, el puerto, la cuenta, la **contraseña de
aplicación** y el remitente, y pulsa «Enviar correo de prueba».

- Con Gmail o Google Workspace: `smtp.gmail.com`, `587` y STARTTLS. La contraseña de aplicación
  se crea en Cuenta de Google → Seguridad → Verificación en dos pasos → Contraseñas de
  aplicación; no es la contraseña normal.
- La contraseña se guarda cifrada con `CORREO_CLAVE` (AES-256-GCM). Nunca vuelve al navegador
  y la auditoría la reemplaza por `[oculto]`. De un error del servidor de correo solo se
  registra su código.
- El correo queda **activo** cuando la prueba pasa. Cambiar cualquier dato lo vuelve a dejar
  sin probar.
- **Sin correo activo:**
  - Estudiantes y docentes del padrón piden su cuenta en `/registro`, con su correo
    institucional y una contraseña. La cuenta queda **pendiente**, y quien la pidió ve «Tu
    cuenta está pendiente de aprobación».
  - El ADMIN las aprueba o rechaza en «Cuentas», donde aparece un contador. Si rechaza una,
    ese correo queda libre para volver a pedirla.
  - «Olvidé mi contraseña» dice que se la pidas a la administración. El ADMIN la restablece
    desde «Cuentas» con una contraseña temporal: se muestra una sola vez y hay que cambiarla
    al entrar.
- **Con correo activo,** el registro y «Olvidé mi contraseña» vuelven solos al código por
  correo.
- En la misma pantalla se guarda el **contacto del agregador**: el correo que va en el
  User-Agent de cada petición a sitios externos. Vacío, no va ninguno.

- `WEB_URL_PUBLICA`: la dirección con la que se entra a Convoca, con `https://` y sin `/` al
  final (`https://convoca.undac.edu.pe`, o `https://<SERVIDOR_NOMBRE>` sin dominio). Todos los
  correos llevan un botón con su enlace directo (crear la cuenta, cambiar la contraseña, la
  bienvenida, la solicitud a la que agregaron a alguien) armado con ella. Sin `https`, la API no
  arranca en producción.

  Si el servidor SMTP falla, la API no se cae: responde «No pudimos enviar el correo» y la
  persona pide otro código. La API escribe en su log que no pudo enviar, sin la dirección.

- `RESPALDO_DIR` (por defecto `/var/backups/convoca`) y `RESPALDO_DIAS` (14).

Si queda algun `GENERAR` o `COMPLETAR`, `make prod-up` se niega a seguir y dice la linea. Si
falta una variable obligatoria, `docker compose` no arranca y dice cual; y si un valor es
invalido, la API, el agregador o nginx no arrancan y lo dicen en sus logs.

**Guarda una copia de `.env.produccion` fuera del servidor** (un gestor de contrasenas o un
archivo cifrado). Sin ella un respaldo se puede restaurar igual, pero hay que volver a generar
los secretos y todas las sesiones se cierran.

## 5. Construir y levantar

```bash
make prod-up
```

Hace, en orden (`infra/scripts/desplegar.sh`): verifica `.env.produccion`, respalda si ya
habia una instalacion corriendo, construye las imagenes, levanta todo (las migraciones antes
que la API) y comprueba `/api/salud` a traves de nginx. La primera vez tarda varios minutos
por la construccion.

Al terminar dice la URL. Para ver el estado y los logs:

```bash
make prod-ps
make prod-logs               # Ctrl+C para salir
```

En modo `letsencrypt`, nginx arranca con un certificado autofirmado provisional y cambia solo
al de Let's Encrypt en cuanto `certbot` lo obtiene (un minuto o dos). Si no llega, mira
`docker compose -f compose.prod.yml --env-file .env.produccion logs certbot`: casi siempre es
que el dominio no apunta al servidor o el puerto 80 no llega desde internet. Para probar sin
gastar intentos (Let's Encrypt limita los fallidos), primero `LETSENCRYPT_PRUEBA=true`.

## 6. Datos iniciales: tramites, primer DIRECTOR y primer ADMIN

```bash
make prod-inicial
```

Carga los tipos de tramite con sus formularios y cadenas de aprobacion, las fuentes del
agregador (sin verificar: un ADMIN decide cuales son confiables) y crea el DIRECTOR de
`DIRECTOR_EMAIL` y el ADMIN de `ADMIN_EMAIL`. **Pide cada contrasena por la terminal** (minimo
12 caracteres, dos veces, sin eco): no van en ningun archivo. Antes de pedir ninguna valida las
variables de las dos cuentas. No crea usuarios de prueba. La semilla de desarrollo
(`make seed`) se niega a correr con `NODE_ENV=production`.

Se puede volver a correr: recarga el catalogo y, si ya hay un DIRECTOR (o un ADMIN) vigente y
activo, no crea otro ni pide su contrasena. Nunca cambia una cuenta existente: si el correo ya
tiene cuenta sin ese rol, se detiene y lo dice.

Despues, con la cuenta ADMIN:

1. `/admin/padron` → «Importar archivos»: los PDF del cuadro de merito de e-UNDAC (o la
   plantilla en Excel). Revisa las filas marcadas, corrige los correos y confirma. Desde ese
   momento cada estudiante crea su cuenta en `/registro` con su correo institucional.
2. `/admin/usuarios` → «Crear cuenta de personal» para docentes, tutores, secretaria, decanato y
   promotoria. A cada uno le llega un correo de bienvenida con un codigo (24 horas) para elegir
   su contrasena.

## 6 bis. Instalacion de demostracion (en lugar del paso 6)

La primera instalacion es una demo para revisar Convoca, no el lanzamiento. En
`.env.produccion`:

```bash
CONVOCA_DEMO=true
CORREO_MODO=ninguno     # la demo no envia correos
DEMO_PASSWORD=...       # generar-secretos.sh ya la puso: 16 letras y cifras
```

y en lugar de `make prod-inicial`:

```bash
make prod-up
make prod-demo
```

`make prod-demo` carga solo datos inventados: las cuentas `<rol>@convoca.test` (estudiante,
tutor, docente, director, decano, promotor, secretaria, admin) con la contrasena
`DEMO_PASSWORD`, 120 estudiantes y un padron inventados (`@demo.convoca.test`), eventos,
tramites en todos los estados, periodos y presupuesto. Fuera de la demo las semillas se niegan
a correr. En la demo:

- cada pantalla lleva la franja «Versión de demostración · datos inventados»;
- el registro, la recuperacion de contrasena y la carga del padron estan cerrados (la API
  responde 403 `CERRADO_EN_DEMO`) y no sale ningun correo;
- no se agenda el agregador (paso 7): sus eventos serian reales.

Para pasar al lanzamiento real se borra la demo entera (`make prod-down` y despues
`docker volume rm` de los volumenes `convoca-prod_*`, o un servidor limpio), se pone
`CONVOCA_DEMO=false`, `CORREO_MODO=smtp` (el correo se configura despues en `/admin/correo`), y
se sigue desde el paso 5.

Para verla en una laptop antes, `make demo-local` la levanta igual (proyecto `convoca-demo`,
variables en `.env.demo`, `https://<IP de la laptop>:8443`) y la deja corriendo;
`make demo-local-down` la baja.

## 7. Tareas programadas y primer respaldo

```bash
sudo infra/scripts/instalar-cron.sh          # agregador cada 6 h y respaldo a las 03:30 de Lima
make prod-respaldo                           # el primer respaldo, ahora
ls -l /var/backups/convoca/
```

`instalar-cron.sh` escribe `/etc/cron.d/convoca` (las tareas corren con tu usuario, que
debe estar en el grupo `docker`), crea `RESPALDO_DIR` y `/var/log/convoca/` y deja la rotacion
de logs. Cron usa la hora del servidor, que puede no ser la de Lima: el script convierte las
03:30 de Lima a la hora local (Peru no tiene horario de verano) y muestra la hora que quedo
programada. Si despues cambias la zona horaria del servidor, vuelve a correrlo. Para probar el agregador sin esperar:

```bash
docker compose -f compose.prod.yml --env-file .env.produccion run --rm agregador
```

Cada respaldo es una carpeta `RESPALDO_DIR/AAAAMMDD-HHMMSS/` con:

- `postgres.dump`: `pg_dump` en formato custom (base completa, con auditoria y triggers).
- `minio.tar.gz`: el bucket completo (adjuntos y PDFs).
- `SHA256SUMS`: para verificar que no se corrompieron.

Se conservan los ultimos `RESPALDO_DIAS`. **Copialos a otra maquina**: un respaldo en el mismo
disco no sirve si se pierde el disco. Por ejemplo, desde otra maquina:

```bash
rsync -a usuario@servidor:/var/backups/convoca/ /ruta/de/copias/convoca/
```

## Operacion diaria

### Actualizar a una version nueva

```bash
cd /opt/convoca
git pull                     # o git checkout <etiqueta>
make prod-up                 # respalda, reconstruye, migra y levanta
```

Las migraciones nuevas se aplican solas (`prisma migrate deploy`) antes de que arranque la
API. Si una falla, la API no arranca y la version anterior de los datos queda intacta en el
respaldo que se acaba de hacer.

Si el despliegue sale bien, `make prod-up` borra las imagenes viejas de Convoca (las que
quedaron sin nombre al reconstruir y las de otra `CONVOCA_VERSION`); si falla, no borra nada.
Solo toca imagenes con la etiqueta `convoca.proyecto`, nunca otras del servidor. La cache de
construccion de Docker si crece con el tiempo; se ve con `docker system df` y se limpia con
`docker builder prune`.

### Restaurar un respaldo

```bash
make prod-restaurar DESDE=/var/backups/convoca/20261207-033000
```

Verifica las sumas, pide escribir `RESTAURAR`, detiene nginx y la API, **reemplaza** la base y
el bucket por los del respaldo y vuelve a levantar todo. Las migraciones que el respaldo no
tuviera se aplican al arrancar. Para restaurar en un servidor nuevo: pasos 1 a 5, copiar la
carpeta del respaldo y `make prod-restaurar` (no hace falta `make prod-inicial`).

`make prod-check` prueba este camino completo en cada corrida: respalda, borra los volumenes,
levanta una base limpia, restaura y comprueba que vuelven los usuarios, la auditoria y los
archivos.

### Rotar un secreto

Edita `.env.produccion` y aplica segun cual sea:

- `JWT_SECRET`: `make prod-up`. Cierra todas las sesiones (todos vuelven a entrar).
- `REDIS_PASSWORD`, `MINIO_ROOT_PASSWORD`, `MINIO_APP_PASSWORD`: `make prod-up`. `minio-init`
  actualiza la contrasena del usuario de la app.
- `POSTGRES_PASSWORD`: Postgres solo la lee al crear la base, asi que primero hay que
  cambiarla dentro, **antes** de editar el archivo:

  ```bash
  docker compose -f compose.prod.yml --env-file .env.produccion exec postgres \
    psql -U convoca -d convoca -c "ALTER USER convoca PASSWORD 'la-nueva'"
  ```

  y despues ponerla en `.env.produccion` y `make prod-up`. Genera la nueva con
  `openssl rand -hex 32`.

### Otros comandos

```bash
make prod-ps                 # estado
make prod-logs               # logs de todo
make prod-down               # detiene todo (conserva los datos)
```

## Piloto en el servidor del grupo

El servidor del curso (`192.168.254.23`, usuario `will`) empezo con la demo de datos inventados
y desde diciembre de 2026 lleva **el piloto con los estudiantes y docentes reales de la
EFPISC** (`CONVOCA_DEMO=false`, registro abierto, codigos por correo con Gmail), en la misma
URL del tunel. Ese servidor no es como el de esta guia, y por eso tiene su propio camino:

- **Docker sin root** (rootless, socket `/run/user/<uid>/docker.sock`; `comun.sh` lo detecta),
  sin `sudo`, y solo los **puertos 8100 a 8199**.
- **RAM compartida y justa** (unos 7 GB en total, menos de 3 libres): **ahi no se construye**.
  Las imagenes se construyen en la laptop y se cargan por SSH.
- Sin dominio. La URL publica la da un **tunel rapido de Cloudflare**
  (`https://<algo>.trycloudflare.com`), que cambia cada vez que el contenedor del tunel arranca.
- Politicas del servidor: prohibido escanear la red (los puertos se revisan con `docker ps`,
  nunca desde afuera) y prohibido publicar datos personales ajenos. El padron real del piloto
  se carga **llamando a la API como ADMIN** desde la laptop: los archivos no se copian al
  servidor y nunca entran al repositorio ni a una imagen (`Padrón_Estudiantes/` esta en
  `.gitignore` y `.dockerignore`). Solo lo ven las cuentas ADMIN y DIRECTOR.
- **cloudflared no se reinicia ni se recrea nunca**: cada arranque del tunel rapido da otra
  URL. `grupo-servidor.sh` levanta todo lo demas por nombre (`up` de un servicio no toca a los
  que dependen de el) y comprueba al final que el contenedor del tunel sigue siendo el mismo y
  arrancado a la misma hora. Nunca `dcg down`, `dcg up` sin servicios ni `--remove-orphans`.

### Desplegar o actualizar (desde la laptop)

```bash
make grupo-desplegar         # con todo commiteado: las imagenes llevan el commit como version
```

`infra/scripts/grupo-desplegar.sh` construye `convoca/{api,web,agregador,herramientas}:<commit>`,
carga en el servidor las que le falten (`docker save | ssh docker load`), copia a `~/convoca`
solo la configuracion y los scripts (`compose.prod.yml`, `compose.grupo.yml`, el ejemplo de
variables y `infra/scripts`) y corre alla `infra/scripts/grupo-servidor.sh`, que:

- la primera vez crea `~/convoca/.env.produccion` **en el servidor** (secretos nuevos que no
  salen de ahi; modo demo, `CORREO_MODO=ninguno`, `CONVOCA_COMPOSE_EXTRA=compose.grupo.yml`)
  y, ya levantado, carga la semilla demo;
- habilita el Docker del usuario al arranque (`systemctl --user enable docker`; linger ya esta
  activo), para que la demo vuelva sola tras un reinicio;
- levanta todo menos cloudflared (solo lo arranca si no estaba corriendo) y muestra las URL
  (`grupo-tunel.sh`).

### Correo del piloto

Hasta ahora el piloto no tiene correo, y `.env.produccion` no lleva ningún dato SMTP. Las cuentas
de estudiantes y docentes esperan la aprobación del ADMIN. Cuando haya una cuenta de Gmail con
contraseña de aplicación, se configura en `/admin/correo` (ver «Correo desde el panel»).

### Como se paso de la demo al piloto (una vez)

1. En `.env.produccion`: `CONVOCA_DEMO=false`, `CORREO_MODO=smtp`, `CORREO_CLAVE` nueva,
   `ADMIN_EMAIL=admin@convoca.test` (con nombre y apellidos), `DIRECTOR_EMAIL` vacío, y sin
   `SMTP_*` ni `AGREGADOR_CONTACTO`.
2. Borrar los datos de la demo, **solo los volumenes de Convoca** y despues de leer sus
   nombres (`docker volume ls`): se paran y quitan los contenedores `postgres`, `redis` y
   `minio` (`dcg stop` + `dcg rm -f` con esos nombres) y se borran
   `convoca-prod_postgres_datos`, `convoca-prod_redis_datos` y `convoca-prod_minio_datos`. La
   red `tunel` y cloudflared no se tocan.
3. `make grupo-desplegar` (migraciones en la base vacia, API y nginx).
4. Carga inicial sin DIRECTOR: `dcg run --rm -T herramientas npm run --silent db:inicial`, con la
   contrasena del ADMIN por stdin. El ADMIN conservo la que tenia en la demo (`DEMO_PASSWORD`).
5. `dcg run --rm agregador` para que la cartelera tenga eventos reales.
6. Padron: desde la laptop, como ADMIN, `POST /api/padron/leer` con cada archivo y
   `POST /api/padron/importar` con las filas de la vista previa (los cinco cuadros de merito y
   `Padrón_Estudiantes/docentes.csv` con `tipo=DOCENTE`). Dos correos repetidos se resolvieron
   a mano en la vista previa: el mas antiguo conserva el correo base y el mas reciente suma una
   letra mas del apellido materno.
7. El DIRECTOR se crea desde «Cuentas» (personal administrativo, roles DIRECTOR, DOCENTE y
   TUTOR) con una contrasena asignada que cambia al entrar; su fila del padron de docentes
   queda «Con cuenta». Decanato, secretaria y promotores se crean igual cuando haga falta.

Nadie más tiene cuenta al empezar: estudiantes y docentes la piden en `/registro`, y el ADMIN
la aprueba mientras no haya correo.

### Que cambia `compose.grupo.yml`

- nginx publica **solo `8180`**, en HTTPS con certificado autofirmado (red local). Un pedido
  HTTP a ese puerto se redirige a HTTPS en el mismo puerto.
- `cloudflared` (`cloudflare/cloudflared`, version fija) abre el tunel. Habla **HTTP** con nginx
  por la red `tunel`, que solo comparten los dos, al puerto 8081 de nginx. Ese puerto no se
  publica y nginx solo se lo atiende a la IP fija de cloudflared (`TUNEL_IP`); a cualquier otro
  le responde 403. Solo en ese servidor nginx cree `CF-Connecting-IP` (la IP real del cliente,
  para el limite de peticiones y la auditoria) y le dice a la API `X-Forwarded-Proto: https`.
  En el resto, nginx reemplaza la cabecera con el protocolo real: nadie puede colar la suya.
- Limites de memoria en cada contenedor (uso real medido recien desplegada, con la demo cargada:
  unos 345 MB en total). Lo que queda corriendo suma 1,25 GB de tope (postgres
  y minio 320 MB, api 384 MB con heap de Node de 256 MB, redis y cloudflared 96 MB, nginx
  64 MB); las tareas de una vez tienen su propio tope (herramientas 768 MB, migraciones 384 MB,
  agregador 256 MB).
- Sin certbot, y sin construir nada (`build: !reset`, `pull_policy: never`).

### Operar en el servidor

```bash
ssh -i ~/.ssh/convoca_grupo will@192.168.254.23
cd ~/convoca
infra/scripts/grupo-tunel.sh   # URL actual del tunel; si cambio, actualiza WEB_URL_PUBLICA
alias dcg='docker compose -f compose.prod.yml -f compose.grupo.yml --env-file .env.produccion'
dcg ps                         # estado y puertos publicados (solo nginx, 8180)
dcg logs -f --tail=100 api
docker stats --no-stream       # memoria de cada contenedor
dcg run --rm agregador         # importar convocatorias externas a mano
```

`WEB_URL_PUBLICA` arma los enlaces de los correos: `grupo-tunel.sh` la mantiene al dia (y
recrea solo la API si cambio).

### Pendiente en el servidor del grupo

- **Respaldos**: con datos reales ya no puede esperar mucho (ver abajo).

- **Adelgazar la imagen `herramientas`**: hoy es la etapa `build` completa (todas las
  dependencias de desarrollo y el codigo), la mas pesada de cargar por SSH. Bastaria con el
  CLI de Prisma, tsx y `prisma/`.
- **Respaldos automaticos** con `respaldo.sh` (cron del usuario: `crontab -e`, sin `sudo`, con
  `RESPALDO_DIR=~/convoca/respaldos`) y **traerlos a la laptop** (`rsync` desde la laptop).
  `instalar-cron.sh` escribe en `/etc/cron.d` y necesita root: aqui no sirve tal cual.
- **El agregador en el crontab del usuario** (cada 6 horas, `dcg run --rm agregador`).
- **Tunel con nombre y URL fija**: necesita una cuenta de Cloudflare y un dominio en ella
  (`cloudflared tunnel create`, el token en `.env.produccion` y `tunnel run`). Mientras tanto la
  URL cambia cada vez que cloudflared se reinicia (incluido un reinicio del servidor):
  `grupo-tunel.sh` dice la nueva. Un tunel rapido no tiene garantia de disponibilidad.
- En la red local (8180) nginx no ve la IP real: Docker sin root la oculta y todo llega como
  `172.19.0.1`, asi que los visitantes de la red local comparten el limite de peticiones (60
  intentos de entrada por minuto) y la auditoria no distingue sus IP. Por el tunel si se ve la
  IP real. Se arregla con el port driver `slirp4netns` de rootlesskit, que es configuracion del
  administrador del servidor.
- Borrar del servidor las imagenes de versiones anteriores tras cada despliegue (el disco
  sobra, pero crece).

## Probar en local antes de desplegar

```bash
make prod-check
```

Levanta `compose.prod.yml` en un proyecto aparte (`convoca-prodcheck`, puertos 18080 y
18443, secretos nuevos y volumenes propios: no toca el entorno de desarrollo) y comprueba:
`/api/salud`, que la web carga sin React de desarrollo, la redireccion a HTTPS, las cabeceras
de seguridad, la carga inicial y que el DIRECTOR entra, que la API rechaza peticiones sin
token, que la semilla se niega a correr, que Postgres, Redis, MinIO y la API no son
alcanzables desde el host, que nada corre como root, y un respaldo restaurado sobre una base
limpia, y al final el modo demo (franja, registro y padron cerrados, sin SMTP, las cuentas
entran con `DEMO_PASSWORD` y no con la del README). Al terminar lo baja todo, tambien si algo falla (`PRODCHECK_CONSERVAR=1` lo deja
levantado para inspeccionarlo).

No prueba el modo `letsencrypt`, que necesita un dominio real apuntando a la maquina.
