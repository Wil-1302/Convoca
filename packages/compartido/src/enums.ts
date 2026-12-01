/**
 * Enums del dominio. Se generan desde apps/api/prisma/schema.prisma (generator
 * "compartido") y se re-exportan tal cual: una sola fuente para api, agregador y web.
 * Cada uno es un objeto (valores, para zod) y un tipo (union de literales).
 */
export * from './generated/prisma/enums.js';
