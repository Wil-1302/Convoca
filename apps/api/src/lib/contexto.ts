import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Datos de la peticion en curso que necesita la auditoria: quien (si ya se
 * autentico) y desde que IP. middleware/audit.ts abre el contexto, middleware/auth.ts
 * completa usuarioId y lib/prisma.ts lo pasa a la base en cada escritura.
 * Fuera de una peticion (worker, semilla) no hay contexto: la accion es "del sistema".
 */
export interface ContextoSolicitud {
  ip: string | null;
  usuarioId: number | null;
}

const almacen = new AsyncLocalStorage<ContextoSolicitud>();

/**
 * Ojo: las consultas de Prisma son perezosas y se ejecutan al hacer await. Hay que
 * esperarlas DENTRO de fn; devolver la promesa sin await la ejecuta fuera del contexto.
 */
export function ejecutarConContexto<T>(contexto: ContextoSolicitud, fn: () => T): T {
  return almacen.run(contexto, fn);
}

export function obtenerContexto(): ContextoSolicitud | undefined {
  return almacen.getStore();
}
