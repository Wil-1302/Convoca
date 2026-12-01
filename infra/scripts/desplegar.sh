#!/usr/bin/env bash
# Esqueleto de despliegue. Se completara cuando se defina el servidor de produccion.
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$RAIZ"

echo "==> Verificando calidad"
npm ci
npm run db:generate --workspace @convoca/api
npx eslint .
npm run typecheck
npm test

echo "==> Compilando"
npm run build --workspace @convoca/api
npm run build --workspace @convoca/web

echo "==> Pendiente: migraciones (prisma migrate deploy), copia de apps/web/dist a nginx"
echo "    y reinicio del servicio de la API."
