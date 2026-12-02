import { env } from './config/env.js';
import { crearApp } from './app.js';
import { vencerPasosOpcionales } from './modulos/aprobaciones/aprobaciones.service.js';
import { cerrarClientes } from './lib/clientes.js';
import { desconectarPrisma } from './lib/prisma.js';

const servidor = crearApp().listen(env.API_PORT, () => {
  console.log(`[api] escuchando en http://localhost:${env.API_PORT} (${env.NODE_ENV})`);
});

// Provisional: cuando exista el worker, esta tarea se mueve alla.
const CADA_15_MIN = 15 * 60 * 1000;
const tareaVencimiento = env.VENCER_PASOS_OPCIONALES
  ? setInterval(() => {
      vencerPasosOpcionales(new Date())
        .then((n) => {
          if (n > 0) console.log(`[api] pasos opcionales omitidos por vencimiento: ${n}`);
        })
        .catch((error: unknown) => {
          console.error('[api] fallo el vencimiento de pasos opcionales', error);
        });
    }, CADA_15_MIN)
  : null;

function apagar(senal: NodeJS.Signals): void {
  if (tareaVencimiento) clearInterval(tareaVencimiento);
  console.log(`[api] ${senal} recibido, cerrando...`);
  servidor.close(() => {
    void Promise.allSettled([cerrarClientes(), desconectarPrisma()]).finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', apagar);
process.on('SIGTERM', apagar);
