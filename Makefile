# Atajos de desarrollo de Convoca. Ejecuta `make` o `make help` para ver la lista.
SHELL := /bin/bash
.DEFAULT_GOAL := help

COMPOSE := docker compose
API     := npm run --workspace @convoca/api

.PHONY: capturas-rediseno rendimiento celular help install env infra dev dev-api dev-web migrate seed seed-demo agregador test logs down lint format typecheck e2e \
        prod-secretos prod-up prod-inicial prod-demo prod-respaldo prod-restaurar prod-logs prod-ps prod-down prod-check \
        demo-local demo-local-down grupo-desplegar

help: ## Muestra esta ayuda
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'

install: ## Instala dependencias del monorepo y genera el cliente de Prisma
	npm install
	$(API) db:generate
	npm run build --workspace @convoca/compartido

env: ## Crea .env desde .env.example si no existe
	@test -f .env || (cp .env.example .env && echo ".env creado desde .env.example")

infra: env ## Levanta postgres, redis y minio y espera a que esten sanos
	$(COMPOSE) up -d --wait postgres redis minio
	$(COMPOSE) up minio-init

dev: infra ## Levanta infraestructura + API + web en modo watch
	@$(MAKE) --no-print-directory -j2 dev-api dev-web

dev-api:
	$(API) dev

dev-web:
	npm run --workspace @convoca/web dev

migrate: ## Crea/aplica migraciones y regenera el cliente (NAME=descripcion, CREATE_ONLY=1 para SQL propio)
	cd apps/api && npx prisma migrate dev $(if $(NAME),--name $(NAME)) $(if $(CREATE_ONLY),--create-only)
	$(API) db:generate

seed: ## Carga datos semilla (idempotente)
	cd apps/api && npx prisma db seed

seed-demo: env seed ## Semilla base + un semestre de demo para los tableros (nunca en produccion)
	cd apps/api && npx tsx --conditions=convoca-fuente --env-file=../../.env prisma/seed-demo.ts

agregador: ## Importa convocatorias externas (ARGS="--fuente=devpost --dry-run")
	npm run agregador -- $(ARGS)

test: ## Ejecuta los tests de todo el monorepo
	npm test

logs: ## Sigue los logs de los contenedores
	$(COMPOSE) logs -f --tail=100

down: ## Detiene los contenedores (conserva los volumenes)
	$(COMPOSE) down

lint: ## ESLint + verificacion de formato
	npx eslint .
	npx prettier --check .

format: ## Formatea con Prettier
	npx prettier --write .

e2e: infra ## Prueba de punta a punta con Playwright (base <base>_e2e, recreada en cada corrida)
	npm run e2e

capturas-rediseno: infra ## Capturas del rediseno a 360 y 1280 px en docs/rediseno/$(R)/ (R=r1, r2... o final)
	@test -n "$(R)" || (echo "Falta R, por ejemplo: make capturas-rediseno R=r1" && exit 1)
	CAPTURAS_REDISENO=$(R) npm run e2e -- rediseno.spec.ts
	@if [ -f docs/rediseno/$(R)/README.md ]; then npx prettier --write docs/rediseno/$(R)/README.md >/dev/null; fi

rendimiento: infra ## Fluidez (CPU 4x) y primera carga en un celular barato (360 px, CPU 6x, 3G lenta)
	RENDIMIENTO=1 npm run e2e -- rendimiento.spec.ts carga.spec.ts

celular: infra ## Guion v1 y registro con codigo enteros en el celular barato (tarda ~10 min)
	RENDIMIENTO=1 npm run e2e -- --project=celular-barato

typecheck: ## Verifica tipos en todos los workspaces
	npm run typecheck

# --- Produccion (compose.prod.yml + .env.produccion). Guia: docs/despliegue.md --------------
PROD := docker compose -f compose.prod.yml --env-file .env.produccion

prod-secretos: ## Produccion: crea .env.produccion con secretos nuevos (no sobrescribe)
	infra/scripts/generar-secretos.sh

prod-up: ## Produccion: respalda si hay algo corriendo, construye y levanta (desplegar.sh)
	infra/scripts/desplegar.sh

prod-inicial: ## Produccion: carga los tramites y crea el primer DIRECTOR y el primer ADMIN (pide las contrasenas)
	$(PROD) run --rm herramientas npm run --silent db:inicial

prod-demo: ## Produccion en modo demo (CONVOCA_DEMO=true): carga los datos inventados
	infra/scripts/demo.sh

prod-respaldo: ## Produccion: respaldo de Postgres y MinIO en RESPALDO_DIR
	infra/scripts/respaldo.sh

prod-restaurar: ## Produccion: restaura un respaldo (DESDE=/ruta/al/respaldo)
	infra/scripts/restaurar.sh $(DESDE)

prod-logs: ## Produccion: sigue los logs
	$(PROD) logs -f --tail=100

prod-ps: ## Produccion: estado de los contenedores
	$(PROD) ps -a

prod-down: ## Produccion: detiene todo (conserva los volumenes)
	$(PROD) down

prod-check: ## Levanta compose.prod.yml en local, lo comprueba de punta a punta y lo baja
	infra/scripts/prod-check.sh

demo-local: ## Levanta la demo en esta maquina como ira al servidor (https://<IP>:8443) y la deja corriendo
	infra/scripts/demo-local.sh

demo-local-down: ## Baja la demo local (conserva sus datos; ARGS=-v los borra)
	docker compose -f compose.prod.yml --env-file .env.demo -p convoca-demo --profile tareas down $(ARGS)

grupo-desplegar: ## Construye aqui y despliega en el servidor del grupo (nunca reinicia el tunel) (docs/despliegue.md)
	infra/scripts/grupo-desplegar.sh
