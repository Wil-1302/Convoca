import express, { type Express, type RequestHandler } from 'express';
import { contextoAuditoria } from './middleware/audit.js';
import { manejarErrores, noEncontrado } from './middleware/error.js';
import { limitarPeticiones } from './middleware/rateLimit.js';
import { ajustesRouter } from './modulos/ajustes/ajustes.routes.js';
import { aprobacionesRouter } from './modulos/aprobaciones/aprobaciones.routes.js';
import { authRouter } from './modulos/auth/auth.routes.js';
import { avisosRouter } from './modulos/avisos/avisos.routes.js';
import { clasesRouter } from './modulos/clases/clases.routes.js';
import { compartirRouter } from './modulos/compartir/compartir.routes.js';
import { cuentasRouter } from './modulos/cuentas/cuentas.routes.js';
import { documentosRouter } from './modulos/documentos/documentos.routes.js';
import { eventosRouter } from './modulos/eventos/eventos.routes.js';
import { periodosRouter } from './modulos/periodos/periodos.routes.js';
import { padronRouter } from './modulos/padron/padron.routes.js';
import { saludRouter } from './modulos/salud/salud.routes.js';
import { tablerosRouter } from './modulos/tableros/tableros.routes.js';
import { crearSolicitudesRouter } from './modulos/solicitudes/solicitudes.routes.js';
import { crearUsuariosRouter } from './modulos/usuarios/usuarios.routes.js';
import { tiposTramiteRouter } from './modulos/tipos-tramite/tipos-tramite.routes.js';

export interface OpcionesApp {
  /**
   * Peticiones por minuto: auth y general por IP; busqueda (de estudiantes) por usuario. Los
   * tests las suben para no chocar con el limite.
   */
  limites?: { auth: number; general: number; busqueda?: number };
}

const UN_MINUTO = 60_000;

/**
 * Proxies cuya cabecera X-Forwarded-For se cree: nginx en la misma maquina (desarrollo) o en
 * la red interna de Docker (produccion, 172.16.0.0/12). Sin esto req.ip seria la IP de nginx y
 * todos compartirian el limite por IP y la IP de la auditoria. nginx reemplaza la cabecera con
 * $remote_addr, asi que un cliente no puede inyectar otra IP.
 */
export const PROXIES_DE_CONFIANZA = 'loopback, uniquelocal';

export function crearApp({ limites = { auth: 60, general: 300 } }: OpcionesApp = {}): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', PROXIES_DE_CONFIANZA);

  // Rate limit antes de parsear nada: /api/auth y el resto de /api con limites propios.
  const limiteAuth = limitarPeticiones({ max: limites.auth, ventanaMs: UN_MINUTO });
  const limiteGeneral = limitarPeticiones({ max: limites.general, ventanaMs: UN_MINUTO });
  const limiteResto: RequestHandler = (req, res, next) => {
    if (req.path === '/auth' || req.path.startsWith('/auth/')) {
      next();
      return;
    }
    limiteGeneral(req, res, next);
  };
  // Buscar estudiantes devuelve nombres y codigos: se limita por usuario (no por IP, que en
  // la universidad comparte todo un laboratorio). Lo aplica la ruta, despues de autenticar.
  const limiteBusqueda = limitarPeticiones({
    max: limites.busqueda ?? 30,
    ventanaMs: UN_MINUTO,
    clave: (req) => (req.usuario ? `usuario:${req.usuario.id}` : `ip:${req.ip ?? ''}`),
  });
  app.use('/api/auth', limiteAuth);
  app.use('/api', limiteResto);

  app.use(express.json({ limit: '1mb' }));
  app.use(contextoAuditoria);

  // Modulos
  app.use('/api/salud', saludRouter);
  app.use('/api/ajustes', ajustesRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/auth', cuentasRouter);
  app.use('/api/eventos', eventosRouter);
  app.use('/api/compartir', compartirRouter);
  app.use('/api/tipos-tramite', tiposTramiteRouter);
  app.use('/api/solicitudes', clasesRouter);
  app.use('/api/solicitudes', documentosRouter);
  app.use('/api/solicitudes', crearSolicitudesRouter(limiteBusqueda));
  app.use('/api/avisos', avisosRouter);
  app.use('/api/tableros', tablerosRouter);
  app.use('/api/usuarios', crearUsuariosRouter(limiteBusqueda));
  app.use('/api/padron', padronRouter);
  app.use('/api/periodos', periodosRouter);
  // /api/bandeja, /api/solicitudes/:id/enviar y /api/solicitudes/:id/decisiones
  app.use('/api', aprobacionesRouter);

  // Siempre al final: 404 y traduccion de errores
  app.use(noEncontrado);
  app.use(manejarErrores);

  return app;
}
