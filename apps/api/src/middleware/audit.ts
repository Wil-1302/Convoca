import type { RequestHandler } from 'express';
import { ejecutarConContexto } from '../lib/contexto.js';

/**
 * Auditoria de toda operacion que cambie datos.
 *
 * El registro lo escriben triggers de PostgreSQL (migracion auditoria_automatica) en
 * la misma transaccion que el cambio: usuario, accion (CREAR / ACTUALIZAR /
 * ELIMINAR), entidad (tabla), entidadId, antes, despues e ip. Asi no depende de que
 * cada servicio se acuerde de auditar, cubre escrituras anidadas y masivas, y no
 * puede quedar un cambio confirmado sin su fila (ni una fila de un cambio revertido).
 * password_hash se quita de las instantaneas y tokens_refresh no se audita.
 *
 * Este middleware abre el contexto de la peticion (ip; auth.ts agrega el usuario),
 * que lib/prisma.ts entrega a la base en cada escritura. Debe montarse antes de las
 * rutas. Los eventos que no son cambios de una tabla (LOGIN, LOGOUT, reuso de un
 * refresh) los registra auth.service.ts de forma explicita.
 */
export const contextoAuditoria: RequestHandler = (req, _res, next) => {
  ejecutarConContexto({ ip: req.ip ?? null, usuarioId: null }, next);
};
