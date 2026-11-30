# Atajos de desarrollo de Convoca. Ejecuta `make` o `make help` para ver la lista.
SHELL := /bin/bash
.DEFAULT_GOAL := help

COMPOSE := docker compose
API     := npm run --workspace @convoca/api
SCHEMA  := apps/api/prisma/schema.prisma

.PHONY: help install env infra dev dev-api dev-web migrate seed test logs down lint format typecheck

help: ## Muestra esta ayuda
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-10s\033[0m %s\n", $$1, $$2}'

install: ## Instala dependencias del monorepo
	npm install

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

migrate: ## Aplica migraciones de Prisma (prisma migrate dev)
	@test -f $(SCHEMA) || (echo "Aun no existe $(SCHEMA). Se crea en una sesion posterior." && exit 1)
	cd apps/api && npx prisma migrate dev --schema prisma/schema.prisma

seed: ## Carga datos semilla
	@test -f $(SCHEMA) || (echo "Aun no existe $(SCHEMA). Se crea en una sesion posterior." && exit 1)
	cd apps/api && npx prisma db seed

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

typecheck: ## Verifica tipos en todos los workspaces
	npm run typecheck
