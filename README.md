# Convoca

Convocatorias y tramites institucionales de la Escuela de Ingenieria de Sistemas - UNDAC.

## Requisitos

- Node.js 20.19+ (`.nvmrc`)
- Docker con Docker Compose
- GNU Make

## Primer arranque

```bash
make install   # dependencias npm
make dev       # crea .env si falta, levanta postgres/redis/minio, API (:4000) y web (:5173)
```

Verificacion:

```bash
curl http://localhost:4000/api/salud
```

Responde `200` con `estado: "ok"` si postgres, redis y minio estan accesibles, o `503` con
`estado: "degradado"` indicando que componente fallo.

Consola de MinIO: http://localhost:9001 (credenciales `MINIO_ROOT_*` del `.env`).

## Comandos

`make help` lista todos los atajos (`dev`, `migrate`, `seed`, `test`, `logs`, ...).

Las reglas de arquitectura y convenciones estan en [CLAUDE.md](CLAUDE.md).
