import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // El .env vive en la raiz del monorepo.
  const env = loadEnv(mode, '../../', '');
  const puertoApi = env.API_PORT ?? '4000';

  return {
    plugins: [react(), tailwindcss()],
    envDir: '../../',
    server: {
      port: Number(env.WEB_PORT ?? '5173'),
      proxy: {
        '/api': `http://localhost:${puertoApi}`,
      },
    },
  };
});
