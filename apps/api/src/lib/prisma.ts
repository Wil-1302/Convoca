import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from '../generated/prisma/client.js';
import { env } from '../config/env.js';
import { obtenerContexto, type ContextoSolicitud } from './contexto.js';

/**
 * Cliente de Prisma de la API. Solo se importa desde *.service.ts (ESLint).
 *
 * La auditoria la escriben triggers de la base (migracion auditoria_automatica) en la
 * misma transaccion que cada cambio. Para que sepan quien y desde donde, toda
 * escritura hecha dentro de una peticion se envuelve en una transaccion que primero
 * fija convoca.usuario_id y convoca.ip con set_config(..., true) (locales a esa
 * transaccion, asi que no se filtran a otra peticion que reuse la conexion).
 */
const base = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });

const ESCRITURAS = new Set<string>([
  'create',
  'createMany',
  'createManyAndReturn',
  'update',
  'updateMany',
  'updateManyAndReturn',
  'upsert',
  'delete',
  'deleteMany',
]);

function fijarContexto(
  cliente: Pick<Prisma.TransactionClient, '$executeRaw'>,
  contexto: ContextoSolicitud,
): Prisma.PrismaPromise<number> {
  const usuarioId = contexto.usuarioId === null ? '' : String(contexto.usuarioId);
  return cliente.$executeRaw`SELECT set_config('convoca.usuario_id', ${usuarioId}, true),
                                    set_config('convoca.ip', ${contexto.ip ?? ''}, true)`;
}

const extendido = base.$extends({
  name: 'contexto-auditoria',
  query: {
    $allModels: {
      async $allOperations({ operation, args, query }) {
        const contexto = obtenerContexto();
        if (!contexto || !ESCRITURAS.has(operation)) return query(args);
        const [, resultado] = await base.$transaction([fijarContexto(base, contexto), query(args)]);
        return resultado;
      },
    },
  },
});

/**
 * Sin $transaction a proposito: una transaccion interactiva sobre el cliente extendido
 * abriria otra transaccion por cada escritura (otra conexion) y podria bloquearse
 * contra si misma. Para transacciones usar `transaccion()`.
 */
export const prisma: Omit<typeof extendido, '$transaction'> = extendido;

export type ClienteTransaccion = Prisma.TransactionClient;

/** Transaccion interactiva con el contexto de auditoria ya fijado. */
export function transaccion<T>(fn: (tx: ClienteTransaccion) => Promise<T>): Promise<T> {
  return base.$transaction(async (tx) => {
    const contexto = obtenerContexto();
    if (contexto) await fijarContexto(tx, contexto);
    return fn(tx);
  });
}

export async function desconectarPrisma(): Promise<void> {
  await base.$disconnect();
}
