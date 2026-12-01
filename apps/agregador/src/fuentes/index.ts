import type { FabricaFuente } from '../corrida.js';
import { CODIGO as DEVPOST, crearFuenteDevpost } from './devpost.js';

/**
 * Fuentes disponibles por codigo. Para agregar una: crear src/fuentes/<codigo>.ts,
 * registrarla aqui y agregar su fila en fuentes_externas (activa, con su config).
 */
export const FUENTES: Record<string, FabricaFuente> = {
  [DEVPOST]: crearFuenteDevpost,
};
