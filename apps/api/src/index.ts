import { env } from './config/env.js';
import { crearApp } from './app.js';
import { cerrarClientes } from './lib/clientes.js';
import { desconectarPrisma } from './lib/prisma.js';

const servidor = crearApp().listen(env.API_PORT, () => {
  console.log(`[api] escuchando en http://localhost:${env.API_PORT} (${env.NODE_ENV})`);
});

function apagar(senal: NodeJS.Signals): void {
  console.log(`[api] ${senal} recibido, cerrando...`);
  servidor.close(() => {
    void Promise.allSettled([cerrarClientes(), desconectarPrisma()]).finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', apagar);
process.on('SIGTERM', apagar);
