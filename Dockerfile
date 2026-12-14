# Imagenes de produccion de Convoca. Un solo Dockerfile multietapa porque las apps comparten
# el monorepo: dependencias y compilacion se hacen una vez y cada imagen toma lo suyo.
#
#   --target api           API (Express), solo dependencias de produccion
#   --target web           Nginx con la web compilada (NODE_ENV=production) y el proxy a la API
#   --target agregador     importador de convocatorias (tarea, no servicio)
#   --target herramientas  prisma migrate deploy y la carga inicial (tareas de una vez)
#
# compose.prod.yml las construye todas; no hace falta llamarlo a mano. Funciona con BuildKit
# (lo normal en Docker CE) y con el builder clasico: nada de RUN --mount ni COPY --chmod.

ARG NODE_IMAGE=node:24-alpine
ARG NGINX_IMAGE=nginx:1.29-alpine

# --- Base: Node con openssl (el motor de migraciones de Prisma lo necesita) ---
FROM ${NODE_IMAGE} AS base
# La etiqueta marca las imagenes de Convoca: desplegar.sh borra las viejas sin tocar otras.
LABEL convoca.proyecto=convoca
RUN apk add --no-cache openssl
WORKDIR /app

# --- Manifiestos del monorepo (solo cambian al cambiar dependencias: buena cache) ---
FROM base AS manifiestos
COPY package.json package-lock.json ./
COPY packages/compartido/package.json packages/compartido/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/agregador/package.json apps/agregador/

# --- Todas las dependencias, para compilar ---
FROM manifiestos AS deps
RUN npm ci --no-audit --no-fund

# --- Compilacion de todo ---
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages packages
COPY apps apps
# prisma generate no se conecta a nada, pero prisma.config.ts exige que DATABASE_URL exista.
RUN cd apps/api && DATABASE_URL=postgresql://solo:para@generar/el-cliente npx prisma generate
RUN npm run build --workspace @convoca/compartido \
 && npm run build --workspace @convoca/api \
 && npm run build --workspace @convoca/agregador
# La web en modo produccion, y se comprueba que no quede React de desarrollo en el bundle:
# jsxDEV y act(...) solo existen en las builds de desarrollo de React.
RUN NODE_ENV=production npm run build --workspace @convoca/web \
 && if grep -lE 'jsxDEV|act\(\.\.\.\)' apps/web/dist/assets/*.js; then \
      echo 'ERROR: el bundle de la web trae React de desarrollo' >&2; exit 1; \
    fi

# --- Dependencias de produccion de cada app ---
# npm deja el CLI de Prisma (con Studio, TypeScript y React) aunque se pida --omit=dev, porque
# ademas de devDependency de la API es peer opcional de @prisma/client: la imagen pesaba 750 MB.
# Por eso se quitan las devDependencies de los manifiestos antes de instalar; las versiones
# siguen siendo las del package-lock.json.
FROM manifiestos AS prod-base
RUN npm pkg delete devDependencies \
 && npm pkg delete devDependencies --workspaces

FROM prod-base AS prod-api
RUN npm install --omit=dev --omit=peer --no-audit --no-fund --workspace @convoca/api

FROM prod-base AS prod-agregador
RUN npm install --omit=dev --omit=peer --no-audit --no-fund --workspace @convoca/agregador

# --- API ---------------------------------------------------------------------
FROM base AS api
ENV NODE_ENV=production
# El codigo queda de root y solo lectura; el proceso corre como "node".
COPY --from=prod-api /app/node_modules ./node_modules
COPY --from=build /app/packages/compartido/package.json packages/compartido/
COPY --from=build /app/packages/compartido/dist packages/compartido/dist
COPY --from=build /app/apps/api/package.json apps/api/
COPY --from=build /app/apps/api/dist apps/api/dist
WORKDIR /app/apps/api
USER node
EXPOSE 4000
# 503 si Postgres, Redis o MinIO no responden: la API no esta sana sin ellos.
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:4000/api/salud || exit 1
CMD ["node", "dist/index.js"]

# --- Agregador -----------------------------------------------------------------
# Es una tarea que corre y termina (cron del host, ver compose.prod.yml): no lleva
# HEALTHCHECK, su estado es el codigo de salida, que el cron registra.
FROM base AS agregador
ENV NODE_ENV=production
COPY --from=prod-agregador /app/node_modules ./node_modules
COPY --from=build /app/packages/compartido/package.json packages/compartido/
COPY --from=build /app/packages/compartido/dist packages/compartido/dist
COPY --from=build /app/apps/agregador/package.json apps/agregador/
COPY --from=build /app/apps/agregador/dist apps/agregador/dist
WORKDIR /app/apps/agregador
USER node
HEALTHCHECK NONE
ENTRYPOINT ["node", "dist/index.js"]

# --- Herramientas: migraciones y carga inicial ---------------------------------
# Lleva el CLI de Prisma y tsx (dependencias de desarrollo), por eso es aparte y no es la
# imagen de la API. Solo corre tareas de una vez: migrate deploy, la carga inicial y la
# comprobacion de que la semilla de pruebas se niega a correr.
FROM build AS herramientas
ENV NODE_ENV=production
WORKDIR /app/apps/api
USER node
HEALTHCHECK NONE
CMD ["npx", "prisma", "migrate", "deploy"]

# --- Web: Nginx con los estaticos ------------------------------------------------
FROM ${NGINX_IMAGE} AS web
LABEL convoca.proyecto=convoca
# openssl genera el certificado autofirmado del modo sin dominio.
RUN apk add --no-cache openssl \
 && rm -f /etc/nginx/conf.d/default.conf \
 && mkdir -p /etc/nginx/certs /etc/nginx/generado /etc/letsencrypt /var/www/certbot \
      /var/cache/nginx /tmp/nginx \
 && chown -R nginx:nginx /etc/nginx/certs /etc/nginx/generado /etc/letsencrypt \
      /var/www/certbot /var/cache/nginx /tmp/nginx
COPY infra/nginx/nginx.conf /etc/nginx/nginx.conf
COPY infra/nginx/convoca.conf.template /etc/nginx/convoca.conf.template
COPY infra/nginx/sitio.conf /etc/nginx/convoca-sitio.inc
COPY infra/nginx/entrypoint.sh /usr/local/bin/convoca-nginx
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
RUN chmod 755 /usr/local/bin/convoca-nginx
# Sin root: escucha en 8080 y 8443 dentro del contenedor; compose publica 80 y 443.
USER nginx
EXPOSE 8080 8443
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/nginx-salud || exit 1
ENTRYPOINT ["convoca-nginx"]
