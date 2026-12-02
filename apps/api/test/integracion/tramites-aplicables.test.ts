import type { FichaEvento, TipoEvento, TipoTramitePublico } from '@convoca/compartido';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { desconectarSemilla, sembrarTramites } from '../../prisma/seed.js';
import { instanteLima } from '../../src/dominio/tiempo-lima.js';
import { desconectarPrisma, prisma } from '../../src/lib/prisma.js';
import { appDePruebas, crearUsuario, limpiarBase, tokenPara } from './ayudantes.js';

/**
 * Que tramites se piden desde un evento es un dato de tipos_tramite (tipos_evento), no
 * codigo de la web: la ficha del evento los lista y la API rechaza vincular un evento de
 * otro tipo.
 */

const app = appDePruebas();
let token = '';
let tutorId = 0;
const eventos = {} as Record<TipoEvento, number>;

beforeAll(async () => {
  await limpiarBase();
  await sembrarTramites();
  token = await tokenPara(await crearUsuario(['ESTUDIANTE']));
  tutorId = (await crearUsuario(['TUTOR'])).id;
  for (const tipo of ['HACKATON', 'CONGRESO', 'CONCURSO', 'BECA', 'FERIA'] as const) {
    const evento = await prisma.evento.create({
      data: {
        tipo,
        titulo: `Evento ${tipo}`,
        descripcion: '-',
        organizador: '-',
        modalidad: 'PRESENCIAL',
        fechaInicio: instanteLima('2026-12-14', '09:00'),
        fechaFin: instanteLima('2026-12-15', '18:00'),
        estado: 'VERIFICADO',
      },
    });
    eventos[tipo] = evento.id;
  }
});

afterAll(async () => {
  await desconectarPrisma();
  await desconectarSemilla();
});

const tramitesDe = async (tipo: TipoEvento): Promise<string[]> => {
  const res = await request(app).get(`/api/eventos/${eventos[tipo]}`).set('Authorization', token);
  expect(res.status).toBe(200);
  return (res.body.data as FichaEvento).tramites.map((t) => t.codigo).sort();
};

describe('tramites aplicables a un evento', () => {
  it('la ficha lista los tramites de su tipo de evento, con nombre y descripcion', async () => {
    expect(await tramitesDe('HACKATON')).toEqual(['APOYO_ECONOMICO', 'HACKATON', 'JUSTIFICACION']);
    expect(await tramitesDe('CONCURSO')).toEqual(['APOYO_ECONOMICO', 'HACKATON', 'JUSTIFICACION']);
    expect(await tramitesDe('FERIA')).toEqual(['APOYO_ECONOMICO', 'CONGRESO', 'JUSTIFICACION']);
    expect(await tramitesDe('BECA')).toEqual(['APOYO_ECONOMICO', 'JUSTIFICACION']);

    const res = await request(app).get(`/api/eventos/${eventos.CONGRESO}`);
    const congreso = (res.body.data as FichaEvento).tramites.find((t) => t.codigo === 'CONGRESO');
    expect(congreso?.nombre).toMatch(/congreso/i);
    expect(congreso?.descripcion).toBeTruthy();
  });

  it('el tramite propio del tipo de evento va primero', async () => {
    const res = await request(app).get(`/api/eventos/${eventos.FERIA}`).set('Authorization', token);
    expect((res.body.data as FichaEvento).tramites[0]?.codigo).toBe('CONGRESO');
  });

  it('un tramite desactivado no se ofrece', async () => {
    await prisma.tipoTramite.update({
      where: { codigo: 'JUSTIFICACION' },
      data: { activo: false },
    });
    try {
      expect(await tramitesDe('HACKATON')).toEqual(['APOYO_ECONOMICO', 'HACKATON']);
    } finally {
      await prisma.tipoTramite.update({
        where: { codigo: 'JUSTIFICACION' },
        data: { activo: true },
      });
    }
  });

  it('el tipo de tramite publica sus tipos de evento', async () => {
    const res = await request(app).get('/api/tipos-tramite').set('Authorization', token);
    const tipos = res.body.data as TipoTramitePublico[];
    expect(tipos.find((t) => t.codigo === 'HACKATON')?.tiposEvento.sort()).toEqual([
      'CONCURSO',
      'HACKATON',
    ]);
    expect(tipos.find((t) => t.codigo === 'PRACTICAS')?.tiposEvento).toEqual([]);
  });

  it('no deja vincular un evento de un tipo al que el tramite no aplica', async () => {
    const res = await request(app).post('/api/solicitudes').set('Authorization', token).send({
      tipo: 'HACKATON',
      eventoId: eventos.CONGRESO,
      docenteResponsableId: tutorId,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('EVENTO_NO_APLICA');

    const desdeConcurso = await request(app)
      .post('/api/solicitudes')
      .set('Authorization', token)
      .send({ tipo: 'HACKATON', eventoId: eventos.CONCURSO, docenteResponsableId: tutorId });
    expect(desdeConcurso.status).toBe(201);
    const apoyo = await request(app)
      .post('/api/solicitudes')
      .set('Authorization', token)
      .send({ tipo: 'APOYO_ECONOMICO', eventoId: eventos.FERIA });
    expect(apoyo.status).toBe(201);
  });

  it('la base no admite un tramite que requiere evento sin tipos de evento', async () => {
    await expect(
      prisma.tipoTramite.update({ where: { codigo: 'HACKATON' }, data: { tiposEvento: [] } }),
    ).rejects.toThrow(/tipos_tramite_evento_con_tipos/);
  });
});
