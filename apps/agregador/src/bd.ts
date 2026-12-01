import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

/**
 * Cliente de Prisma del agregador (generado desde el mismo schema de la API). Sin
 * contexto de peticion: los triggers registran sus cambios como accion del sistema.
 */
export function crearPrisma(databaseUrl: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
}

export type { PrismaClient };
