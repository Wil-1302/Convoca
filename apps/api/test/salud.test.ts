import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const query = vi.fn();
const ping = vi.fn();
const bucketExists = vi.fn();

vi.mock('../src/lib/clientes.js', () => ({
  obtenerPool: () => ({ query }),
  obtenerRedis: () => ({ ping }),
  obtenerMinio: () => ({ bucketExists }),
  cerrarClientes: () => Promise.resolve(),
}));

const { crearApp } = await import('../src/app.js');

describe('GET /api/salud', () => {
  beforeEach(() => {
    query.mockResolvedValue({ rows: [{ '?column?': 1 }] });
    ping.mockResolvedValue('PONG');
    bucketExists.mockResolvedValue(true);
  });

  it('responde 200 cuando todos los componentes estan ok', async () => {
    const res = await request(crearApp()).get('/api/salud');
    expect(res.status).toBe(200);
    expect(res.body.data.estado).toBe('ok');
    for (const nombre of ['postgres', 'redis', 'minio']) {
      expect(res.body.data.componentes[nombre].estado).toBe('ok');
    }
  });

  it('responde 503 y detalla el componente caido', async () => {
    ping.mockRejectedValue(new Error('Connection is closed.'));
    bucketExists.mockResolvedValue(false);

    const res = await request(crearApp()).get('/api/salud');
    expect(res.status).toBe(503);
    expect(res.body.data.estado).toBe('degradado');
    expect(res.body.data.componentes.postgres.estado).toBe('ok');
    expect(res.body.data.componentes.redis).toMatchObject({
      estado: 'error',
      detalle: 'Connection is closed.',
    });
    expect(res.body.data.componentes.minio.detalle).toMatch(/no existe/);
  });
});
