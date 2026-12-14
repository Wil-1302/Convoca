import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // El .env vive en la raiz del monorepo.
  const env = loadEnv(mode, '../../', '');
  const puertoApi = env.API_PORT ?? '4000';

  return {
    plugins: [react(), tailwindcss()],
    // @convoca/compartido desde su fuente (ver packages/compartido/package.json).
    resolve: {
      conditions: ['convoca-fuente', ...defaultClientConditions],
    },
    envDir: '../../',
    build: {
      // Nada de imagenes en base64 dentro del JS: los logos chicos (srcset) se piden solo si
      // hacen falta y quedan en la cache aparte del codigo.
      assetsInlineLimit: (archivo: string) =>
        /\.(webp|png|jpe?g)$/.test(archivo) ? false : undefined,
      rolldownOptions: {
        output: {
          // Cada pantalla va en su pedazo (src/rutas.ts); lo que comparten dos o mas pantallas
          // (iconos, tarjetas, la linea de firmas, zod con los esquemas de compartido) va junto
          // en uno solo. Muchos pedazos chicos son peor que uno mediano con 2 s de latencia
          // por peticion y 6 conexiones.
          codeSplitting: {
            groups: [
              // Lo que carga /entrar se queda en el paquete principal.
              { name: 'index', tags: ['$initial'], priority: 3 },
              // Las animaciones de layout de motion (Marco, LazyMotion): llegan despues de la
              // primera pantalla y no arrastran nada mas.
              {
                name: 'movimiento',
                test: /node_modules[\\/](motion|motion-dom|motion-utils|framer-motion)[\\/]|funciones-movimiento/,
                priority: 2,
              },
              { name: 'comun', minShareCount: 2, priority: 1 },
            ],
          },
        },
      },
    },
    server: {
      port: Number(env.WEB_PORT ?? '5173'),
      proxy: {
        '/api': `http://localhost:${puertoApi}`,
      },
    },
  };
});
