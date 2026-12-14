import { esDemo } from '../../lib/demo.js';
import type { Ajustes } from './ajustes.schema.js';

export function obtenerAjustes(): Ajustes {
  return { demo: esDemo() };
}
