import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AppError } from '../src/lib/app-error.js';
import { responder } from '../src/lib/respuesta.js';
import { manejarErrores, noEncontrado } from '../src/middleware/error.js';
import { validar } from '../src/middleware/validacion.js';

function appDePrueba(): express.Express {
  const app = express();
  app.use(express.json());
  app.get('/conflicto', () => {
    throw AppError.conflicto('Ya existe');
  });
  app.get('/async', async () => {
    await Promise.resolve();
    throw AppError.prohibido();
  });
  app.get('/inesperado', () => {
    throw new Error('detalle interno que no debe filtrarse');
  });
  app.post(
    '/eco/:id',
    validar({
      params: z.object({ id: z.coerce.number().int() }),
      query: z.object({ pagina: z.coerce.number().default(1) }),
      body: z.object({ nombre: z.string().min(1) }),
    }),
    (req, res) => {
      responder(res, { params: req.params, query: req.query, body: req.body as unknown }, 201);
    },
  );
  app.use(noEncontrado);
  app.use(manejarErrores);
  return app;
}

describe('middleware de errores', () => {
  const app = appDePrueba();

  it('traduce AppError a { error: { codigo, mensaje } }', async () => {
    const res = await request(app).get('/conflicto');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: { codigo: 'CONFLICTO', mensaje: 'Ya existe' } });
  });

  it('captura errores de handlers async (Express 5)', async () => {
    const res = await request(app).get('/async');
    expect(res.status).toBe(403);
    expect(res.body.error.codigo).toBe('PROHIBIDO');
  });

  it('oculta los detalles de errores inesperados', async () => {
    const res = await request(app).get('/inesperado');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: { codigo: 'ERROR_INTERNO', mensaje: 'Ocurrio un error inesperado' },
    });
  });

  it('responde 404 con el mismo formato', async () => {
    const res = await request(app).get('/no-existe');
    expect(res.status).toBe(404);
    expect(res.body.error.codigo).toBe('NO_ENCONTRADO');
  });

  it('rechaza JSON mal formado', async () => {
    const res = await request(app)
      .post('/eco/1')
      .set('Content-Type', 'application/json')
      .send('{"nombre":');
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('JSON_INVALIDO');
  });
});

describe('middleware de validacion', () => {
  const app = appDePrueba();

  it('entrega datos parseados y responde { data }', async () => {
    const res = await request(app).post('/eco/7').send({ nombre: 'Ana', extra: 'x' });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      data: { params: { id: 7 }, query: { pagina: 1 }, body: { nombre: 'Ana' } },
    });
  });

  it('reporta todos los campos invalidos', async () => {
    const res = await request(app).post('/eco/abc').send({ nombre: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('VALIDACION');
    expect(res.body.error.detalles).toHaveLength(2);
  });
});
