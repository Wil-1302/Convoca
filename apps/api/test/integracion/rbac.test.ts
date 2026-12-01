import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { EstadoSolicitud, RolUsuario } from '../../src/generated/prisma/client.js';
import { responder } from '../../src/lib/respuesta.js';
import { desconectarPrisma, prisma } from '../../src/lib/prisma.js';
import { autenticar } from '../../src/middleware/auth.js';
import { manejarErrores } from '../../src/middleware/error.js';
import {
  esDocenteDe,
  esDuenoDe,
  esMiembroDe,
  exige,
  param,
  permite,
  tieneRol,
} from '../../src/middleware/rbac.js';
import { appDePruebas, crearUsuario, limpiarBase, tokenPara } from './ayudantes.js';

/**
 * Cadena del tramite de prueba: paso 1 DOCENTE -> paso 2 TUTOR -> paso 3 DIRECTOR.
 *
 *   estudiante   matriculado (ACTIVA) en el curso de `docente`, RETIRADA del de `docenteRetiro`
 *   estudiante2  matriculado en el curso de `docente2`
 */
type Persona =
  | 'estudiante'
  | 'estudiante2'
  | 'docente'
  | 'docente2'
  | 'docenteRetiro'
  | 'tutor'
  | 'tutorVencido'
  | 'director'
  | 'decano'
  | 'secretaria'
  | 'promotor'
  | 'admin'
  | 'docenteDirector';

type NombreSolicitud =
  'paso1' | 'paso2' | 'paso3' | 'borrador' | 'aprobada' | 'observada' | 'grupal' | 'conAcompanante';

const personas = {} as Record<Persona, { id: number }>;
const solicitudes = {} as Record<NombreSolicitud, number>;
const tokens = {} as Record<Persona, string>;
let cursoDocente = 0;
let equipoId = 0;

async function crearCurso(codigo: string, docenteId: number): Promise<number> {
  const curso = await prisma.curso.create({
    data: { codigo, nombre: codigo, ciclo: 7, creditos: 3, docenteId, periodo: '2026-II' },
  });
  return curso.id;
}

beforeAll(async () => {
  await limpiarBase();

  const roles: Record<Persona, (RolUsuario | { rol: RolUsuario; hasta: number })[]> = {
    estudiante: ['ESTUDIANTE'],
    estudiante2: ['ESTUDIANTE'],
    docente: ['DOCENTE'],
    docente2: ['DOCENTE'],
    docenteRetiro: ['DOCENTE'],
    tutor: ['TUTOR'],
    tutorVencido: [{ rol: 'TUTOR', hasta: -1 }],
    director: ['DIRECTOR'],
    decano: ['DECANO'],
    secretaria: ['SECRETARIA'],
    promotor: ['PROMOTOR'],
    admin: ['ADMIN'],
    docenteDirector: ['DOCENTE', 'DIRECTOR'],
  };
  for (const [nombre, lista] of Object.entries(roles) as [Persona, typeof roles.docente][]) {
    personas[nombre] = await crearUsuario(lista);
    tokens[nombre] = await tokenPara(personas[nombre]);
  }

  cursoDocente = await crearCurso('SIS-701', personas.docente.id);
  const cursoDocente2 = await crearCurso('SIS-702', personas.docente2.id);
  const cursoRetiro = await crearCurso('SIS-703', personas.docenteRetiro.id);
  await prisma.matricula.createMany({
    data: [
      { usuarioId: personas.estudiante.id, cursoId: cursoDocente, periodo: '2026-II' },
      {
        usuarioId: personas.estudiante.id,
        cursoId: cursoRetiro,
        periodo: '2026-II',
        estado: 'RETIRADA',
      },
      { usuarioId: personas.estudiante2.id, cursoId: cursoDocente2, periodo: '2026-II' },
    ],
  });

  const tipo = await prisma.tipoTramite.create({
    data: {
      codigo: 'PRUEBA',
      nombre: 'Tramite de prueba',
      descripcion: 'Solo para tests',
      esquemaCampos: [],
      esGrupal: true,
      pasos: {
        create: [
          { orden: 1, rolAprobador: 'DOCENTE' },
          { orden: 2, rolAprobador: 'TUTOR' },
          { orden: 3, rolAprobador: 'DIRECTOR' },
        ],
      },
    },
  });

  const definiciones: Record<
    NombreSolicitud,
    {
      estado: EstadoSolicitud;
      paso: number | null;
      solicitante?: Persona;
      otros?: { persona: Persona; rol: 'INTEGRANTE' | 'DOCENTE_ACOMPANANTE' }[];
    }
  > = {
    paso1: { estado: 'ENVIADA', paso: 1 },
    paso2: { estado: 'EN_REVISION', paso: 2 },
    paso3: { estado: 'EN_REVISION', paso: 3 },
    borrador: { estado: 'BORRADOR', paso: null },
    aprobada: { estado: 'APROBADA', paso: 3 },
    observada: { estado: 'OBSERVADA', paso: 2 },
    // estudiante2 encabeza; estudiante es integrante.
    grupal: {
      estado: 'ENVIADA',
      paso: 1,
      solicitante: 'estudiante2',
      otros: [{ persona: 'estudiante', rol: 'INTEGRANTE' }],
    },
    // estudiante2 con `docente` como acompanante: no lo hace alumno de `docente`.
    conAcompanante: {
      estado: 'ENVIADA',
      paso: 1,
      solicitante: 'estudiante2',
      otros: [{ persona: 'docente', rol: 'DOCENTE_ACOMPANANTE' }],
    },
  };

  for (const [nombre, def] of Object.entries(definiciones) as [
    NombreSolicitud,
    (typeof definiciones)['paso1'],
  ][]) {
    const solicitante = personas[def.solicitante ?? 'estudiante'];
    const solicitud = await prisma.solicitud.create({
      data: {
        codigo: `PRUEBA-${nombre}`,
        tipoTramiteId: tipo.id,
        solicitanteId: solicitante.id,
        estado: def.estado,
        pasoActual: def.paso,
        participantes: {
          create: [
            { usuarioId: solicitante.id, rol: 'RESPONSABLE', confirmado: true },
            ...(def.otros ?? []).map((o) => ({ usuarioId: personas[o.persona].id, rol: o.rol })),
          ],
        },
      },
    });
    solicitudes[nombre] = solicitud.id;
  }

  const evento = await prisma.evento.create({
    data: {
      titulo: 'Hackaton',
      tipo: 'HACKATON',
      descripcion: '-',
      organizador: '-',
      modalidad: 'VIRTUAL',
      fechaInicio: new Date('2026-12-09'),
      fechaFin: new Date('2026-12-10'),
    },
  });
  const equipo = await prisma.equipo.create({
    data: {
      eventoId: evento.id,
      nombre: 'Equipo',
      liderId: personas.estudiante.id,
      cupo: 4,
      miembros: {
        create: [
          { usuarioId: personas.estudiante.id },
          { usuarioId: personas.estudiante2.id },
          { usuarioId: personas.docente.id, estado: 'RETIRADO' },
        ],
      },
    },
  });
  equipoId = equipo.id;
});

afterAll(desconectarPrisma);

describe('endpoint temporal GET /api/temporal/solicitudes/:id (dueno o aprobador)', () => {
  const app = appDePruebas();
  const ver = (persona: Persona, solicitud: NombreSolicitud | number): request.Test =>
    request(app)
      .get(
        `/api/temporal/solicitudes/${typeof solicitud === 'number' ? solicitud : solicitudes[solicitud]}`,
      )
      .set('Authorization', tokens[persona]);

  // [persona, solicitud, status esperado, por que]
  const casos: [Persona, NombreSolicitud, number, string][] = [
    // Dueno
    ['estudiante', 'paso1', 200, 'es el solicitante'],
    ['estudiante', 'borrador', 200, 'su borrador'],
    ['estudiante', 'aprobada', 200, 'su solicitud cerrada'],
    ['estudiante2', 'paso1', 403, 'solicitud ajena'],
    ['estudiante', 'grupal', 403, 'integrante no es dueno'],
    ['estudiante2', 'grupal', 200, 'encabeza la grupal'],

    // DOCENTE: solo sus alumnos y solo en su paso
    ['docente', 'paso1', 200, 'paso DOCENTE y el solicitante es su alumno'],
    ['docente2', 'paso1', 403, 'paso DOCENTE pero no es su alumno'],
    ['docenteRetiro', 'paso1', 403, 'el alumno se retiro de su curso'],
    ['docente', 'grupal', 200, 'un integrante es su alumno'],
    ['docente2', 'grupal', 200, 'el solicitante es su alumno'],
    ['docente', 'conAcompanante', 403, 'ser acompanante no hace alumno a nadie'],
    ['docente2', 'conAcompanante', 200, 'el solicitante es su alumno'],
    ['docente', 'paso2', 403, 'el paso actual es del TUTOR'],
    ['docente', 'borrador', 403, 'un borrador no se firma'],

    // TUTOR: solo lo que le toca firmar
    ['tutor', 'paso2', 200, 'paso TUTOR'],
    ['tutor', 'paso1', 403, 'paso DOCENTE'],
    ['tutor', 'paso3', 403, 'paso DIRECTOR'],
    ['tutor', 'observada', 403, 'observada: espera correccion, no firma'],
    ['tutorVencido', 'paso2', 403, 'su rol TUTOR vencio'],

    // DIRECTOR
    ['director', 'paso3', 200, 'paso DIRECTOR'],
    ['director', 'paso1', 403, 'aun no llega a su paso'],
    ['director', 'aprobada', 403, 'ya no esta en revision'],
    ['docenteDirector', 'paso3', 200, 'firma como DIRECTOR'],
    ['docenteDirector', 'paso1', 403, 'como DOCENTE no tiene alumnos ahi'],

    // Roles sin paso en la cadena
    ['decano', 'paso3', 403, 'DECANO no esta en la cadena'],
    ['secretaria', 'paso2', 403, 'SECRETARIA no esta en la cadena'],
    ['promotor', 'paso1', 403, 'PROMOTOR no esta en la cadena'],
    ['admin', 'paso1', 403, 'ADMIN no salta las reglas'],
  ];

  it.each(casos)('%s -> %s = %i (%s)', async (persona, solicitud, esperado) => {
    const res = await ver(persona, solicitud);
    expect(res.status).toBe(esperado);
    if (esperado === 403) {
      expect(res.body).toEqual({
        error: { codigo: 'PROHIBIDO', mensaje: 'No tienes permiso para esta accion' },
      });
    } else {
      expect(res.body.data.id).toBe(solicitudes[solicitud]);
    }
  });

  it('una solicitud inexistente da 403, no 404 (no revela que ids existen)', async () => {
    expect((await ver('director', 999_999)).status).toBe(403);
  });

  it('sin token da 401 y un id invalido da 400', async () => {
    const sinToken = await request(app).get(`/api/temporal/solicitudes/${solicitudes.paso1}`);
    expect(sinToken.status).toBe(401);
    expect(
      (
        await request(app)
          .get('/api/temporal/solicitudes/abc')
          .set('Authorization', tokens.director)
      ).status,
    ).toBe(400);
  });
});

describe('exige y reglas de pertenencia sobre cursos y equipos', () => {
  const app = express();
  const ok = (_req: express.Request, res: express.Response): void => {
    responder(res, { ok: true });
  };
  app.get('/directivos', autenticar, exige('DIRECTOR', 'DECANO'), ok);
  app.get('/cursos/:id', autenticar, permite(esDocenteDe(param('id'))), ok);
  app.get('/equipos/:id', autenticar, permite(esMiembroDe(param('id'))), ok);
  app.get(
    '/solicitudes/:id',
    autenticar,
    permite(tieneRol('SECRETARIA'), esDuenoDe(param('id'))),
    ok,
  );
  app.get('/sin-autenticar', exige('ADMIN'), ok);
  app.use(manejarErrores);

  const pedir = (ruta: string, persona: Persona): request.Test =>
    request(app).get(ruta).set('Authorization', tokens[persona]);

  it.each<[Persona, number]>([
    ['director', 200],
    ['decano', 200],
    ['docenteDirector', 200],
    ['docente', 403],
    ['estudiante', 403],
    ['secretaria', 403],
    ['admin', 403],
  ])('exige(DIRECTOR, DECANO): %s = %i', async (persona, esperado) => {
    expect((await pedir('/directivos', persona)).status).toBe(esperado);
  });

  it('exige sin autenticar antes responde 401', async () => {
    expect((await request(app).get('/sin-autenticar')).status).toBe(401);
  });

  it.each<[Persona, number]>([
    ['docente', 200],
    ['docente2', 403],
    ['estudiante', 403],
    ['director', 403],
    ['admin', 403],
  ])('esDocenteDe(curso): %s = %i', async (persona, esperado) => {
    expect((await pedir(`/cursos/${cursoDocente}`, persona)).status).toBe(esperado);
  });

  it.each<[Persona, number, string]>([
    ['estudiante', 200, 'lider y miembro'],
    ['estudiante2', 200, 'miembro activo'],
    ['docente', 403, 'miembro RETIRADO'],
    ['docente2', 403, 'no es miembro'],
    ['admin', 403, 'ADMIN no salta las reglas'],
  ])('esMiembroDe(equipo): %s = %i (%s)', async (persona, esperado) => {
    expect((await pedir(`/equipos/${equipoId}`, persona)).status).toBe(esperado);
  });

  it('esMiembroDe un equipo inexistente da 403', async () => {
    expect((await pedir('/equipos/999999', 'estudiante')).status).toBe(403);
  });

  it.each<[Persona, number, string]>([
    ['estudiante', 200, 'dueno'],
    ['secretaria', 200, 'por rol'],
    ['estudiante2', 403, 'ni dueno ni rol'],
  ])('permite(tieneRol, esDuenoDe) combina con OR: %s = %i (%s)', async (persona, esperado) => {
    expect((await pedir(`/solicitudes/${solicitudes.paso1}`, persona)).status).toBe(esperado);
  });
});
