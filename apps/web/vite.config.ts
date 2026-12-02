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
      // Prisma Studio deja React 19 en la raiz del monorepo: una sola copia, la de la web.
      dedupe: ['react', 'react-dom'],
    },
    envDir: '../../',
    server: {
      port: Number(env.WEB_PORT ?? '5173'),
      proxy: {
        '/api': `http://localhost:${puertoApi}`,
      },
    },
  };
});
