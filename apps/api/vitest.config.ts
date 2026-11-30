import { defineConfig } from 'vitest/config';

// Variables ficticias para que config/env.ts valide al importar.
// Ningun test se conecta a servicios reales: los clientes se crean bajo demanda
// y los tests de salud los reemplazan con mocks.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      API_PORT: '4000',
      DATABASE_URL: 'postgresql://convoca:convoca@localhost:5433/convoca',
      REDIS_URL: 'redis://localhost:6379',
      MINIO_ENDPOINT: 'localhost',
      MINIO_PORT: '9000',
      MINIO_USE_SSL: 'false',
      MINIO_ACCESS_KEY: 'test',
      MINIO_SECRET_KEY: 'test-secret',
      MINIO_BUCKET: 'convoca',
    },
  },
});
