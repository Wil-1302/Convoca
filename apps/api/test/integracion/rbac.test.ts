import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { EstadoSolicitud, RolUsuario } from '../../src/generated/prisma/client.js';
import { responder } from '../../src/lib/respuesta.js';
import { desconectarPrisma, prisma } from '../../src/lib/prisma.js';
import { autenticar } from '../../src/middleware/auth.js';
import { manejarErrores } from '../../src/middleware/error.js';
import {
  esAprobadorDe,
  esDocenteDe,
  esDuenoDe,
  esMiembroDe,
  exige,
  param,
  permite,
  tieneRol,
} from '../../src/middleware/rbac.js';
import { validar } from '../../src/middleware/validacion.js';
import { crearUsuario, limpiarBase, tokenPara } from './ayudantes.js';

/**
 * Dos tramites de prueba:
 *   CON_DOCENTE  paso 1 DOCENTE -> paso 2 DIRECTOR
 *   CON_TUTOR    paso 1 TUTOR   -> paso 2 DIRECTOR
 * Los pasos DOCENTE y TUTOR los firma solo el docente responsable de cada solicitud, con
 * rol DOCENTE o TUTOR vigente; no hace falta que los participantes sean sus alumnos.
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
  | 'tutor2'
  | 'tutorVencido'
  | 'director'
  | 'decano'
  | 'secretaria'
  | 'promotor'
  | 'admin'
  | 'docenteDirector';

type NombreSolicitud =
  | 'docPaso1'
  | 'docNoAlumno'
  | 'docRetirado'
  | 'grupal'
  | 'conAcompanante'
  | 'tutPaso1'
  | 'tutVencido'
  | 'tutPaso2'
  | 'tutConDocente'
  | 'docConTutor'
  | 'borrador'
  | 'aprobada'
  | 'observada';

const personas = {} as Record<Persona, { id: number }>;
const solicitudes = {} as Record<NombreSolicitud, number>;
const tokens = {} as Record<Persona, string>;
const tipos = { CON_DOCENTE: 0, CON_TUTOR: 0, SOLO_DIRECTOR: 0 };
let cursoDocente = 0;
let equipoId = 0;

async function crearCurso(codigo: string, docenteId: number): Promise<number> {
  const curso = await prisma.curso.create({
    data: { codigo, nombre: codigo, ciclo: 7, creditos: 3, docenteId, periodo: '2026-II' },
  });
  return curso.id;
}

async function crearTipo(codigo: keyof typeof tipos, roles: RolUsuario[]): Promise<void> {
  const tipo = await prisma.tipoTramite.create({
    data: {
      codigo,
      nombre: codigo,
      descripcion: 'Solo para tests',
      esquemaCampos: [],
      esGrupal: true,
      pasos: { create: roles.map((rolAprobador, i) => ({ orden: i + 1, rolAprobador })) },
    },
  });
  tipos[codigo] = tipo.id;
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
    tutor2: ['TUTOR'],
    tutorVencido: ['TUTOR'], // se le vence el rol despues de crear su solicitud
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

  await crearTipo('CON_DOCENTE', ['DOCENTE', 'DIRECTOR']);
  await crearTipo('CON_TUTOR', ['TUTOR', 'DIRECTOR']);
  await crearTipo('SOLO_DIRECTOR', ['DIRECTOR']);

  const definiciones: Record<
    NombreSolicitud,
    {
      tipo: keyof typeof tipos;
      estado: EstadoSolicitud;
      paso: number | null;
      responsable: Persona | null;
      solicitante?: Persona;
      otros?: { persona: Persona; rol: 'INTEGRANTE' | 'DOCENTE_ACOMPANANTE' }[];
    }
  > = {
    docPaso1: { tipo: 'CON_DOCENTE', estado: 'ENVIADA', paso: 1, responsable: 'docente' },
    // docente2 es el responsable pero estudiante no es su alumno.
    docNoAlumno: { tipo: 'CON_DOCENTE', estado: 'ENVIADA', paso: 1, responsable: 'docente2' },
    docRetirado: {
      tipo: 'CON_DOCENTE',
      estado: 'ENVIADA',
      paso: 1,
      responsable: 'docenteRetiro',
    },
    // estudiante2 encabeza; estudiante es integrante.
    grupal: {
      tipo: 'CON_DOCENTE',
      estado: 'ENVIADA',
      paso: 1,
      responsable: 'docente',
      solicitante: 'estudiante2',
      otros: [{ persona: 'estudiante', rol: 'INTEGRANTE' }],
    },
    // estudiante2 con `docente` como acompanante: no lo hace alumno de `docente`.
    conAcompanante: {
      tipo: 'CON_DOCENTE',
      estado: 'ENVIADA',
      paso: 1,
      responsable: 'docente',
      solicitante: 'estudiante2',
      otros: [{ persona: 'docente', rol: 'DOCENTE_ACOMPANANTE' }],
    },
    tutPaso1: { tipo: 'CON_TUTOR', estado: 'EN_REVISION', paso: 1, responsable: 'tutor' },
    tutVencido: { tipo: 'CON_TUTOR', estado: 'ENVIADA', paso: 1, responsable: 'tutorVencido' },
    tutPaso2: { tipo: 'CON_TUTOR', estado: 'EN_REVISION', paso: 2, responsable: 'tutor' },
    // Cruzados: el responsable solo necesita uno de los dos roles.
    tutConDocente: { tipo: 'CON_TUTOR', estado: 'ENVIADA', paso: 1, responsable: 'docente' },
    docConTutor: { tipo: 'CON_DOCENTE', estado: 'ENVIADA', paso: 1, responsable: 'tutor' },
    borrador: { tipo: 'CON_TUTOR', estado: 'BORRADOR', paso: null, responsable: null },
    aprobada: { tipo: 'CON_TUTOR', estado: 'APROBADA', paso: 2, responsable: 'tutor' },
    observada: { tipo: 'CON_TUTOR', estado: 'OBSERVADA', paso: 1, responsable: 'tutor' },
  };

  for (const [nombre, def] of Object.entries(definiciones) as [
    NombreSolicitud,
    (typeof definiciones)['docPaso1'],
  ][]) {
    const solicitante = personas[def.solicitante ?? 'estudiante'];
    const solicitud = await prisma.solicitud.create({
      data: {
        codigo: `PRUEBA-${nombre}`,
        tipoTramiteId: tipos[def.tipo],
        solicitanteId: solicitante.id,
        docenteResponsableId: def.responsable ? personas[def.responsable].id : null,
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

  // El rol de tutorVencido vence despues de que su solicitud ya se envio.
  await prisma.rolAsignado.updateMany({
    where: { usuarioId: personas.tutorVencido.id },
    data: { vigenteHasta: new Date(Date.now() - 3 * 86_400_000) },
  });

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

describe('permite(esDuenoDe, esAprobadorDe) sobre solicitudes', () => {
  // Misma cadena de middleware que usara GET /api/solicitudes/:id.
  const app = express();
  app.get(
    '/solicitudes/:id',
    autenticar,
    validar({ params: z.object({ id: z.coerce.number().int().positive() }) }),
    permite(esDuenoDe(param('id')), esAprobadorDe(param('id'))),
    (req, res) => {
      responder(res, { id: Number(req.params.id) });
    },
  );
  app.use(manejarErrores);

  const ver = (persona: Persona, solicitud: NombreSolicitud | number): request.Test =>
    request(app)
      .get(`/solicitudes/${typeof solicitud === 'number' ? solicitud : solicitudes[solicitud]}`)
      .set('Authorization', tokens[persona]);

  // [persona, solicitud, status esperado, por que]
  const casos: [Persona, NombreSolicitud, number, string][] = [
    // Dueno
    ['estudiante', 'docPaso1', 200, 'es el solicitante'],
    ['estudiante', 'borrador', 200, 'su borrador'],
    ['estudiante', 'aprobada', 200, 'su solicitud cerrada'],
    ['estudiante2', 'docPaso1', 403, 'solicitud ajena'],
    ['estudiante', 'grupal', 403, 'integrante no es dueno'],
    ['estudiante2', 'grupal', 200, 'encabeza la grupal'],

    // Pasos DOCENTE y TUTOR: solo el docente responsable
    ['docente', 'docPaso1', 200, 'responsable'],
    ['docente2', 'docPaso1', 403, 'otro docente: no es el responsable'],
    ['docente', 'docNoAlumno', 403, 'es su alumno pero no es el responsable'],
    ['docente2', 'docNoAlumno', 200, 'responsable aunque el solicitante no sea su alumno'],
    ['docenteRetiro', 'docRetirado', 200, 'responsable aunque el alumno se retiro'],
    ['docente', 'grupal', 200, 'responsable de la grupal'],
    ['docente2', 'grupal', 403, 'el solicitante es su alumno pero no es el responsable'],
    ['docente', 'conAcompanante', 200, 'responsable y acompanante (visita tecnica)'],
    ['docente', 'borrador', 403, 'un borrador no se firma'],
    ['docenteDirector', 'docPaso1', 403, 'tiene el rol DOCENTE pero no es el responsable'],
    ['tutor', 'tutPaso1', 200, 'tutor responsable en su paso'],
    ['tutor2', 'tutPaso1', 403, 'otro tutor'],
    ['tutorVencido', 'tutVencido', 403, 'responsable con el rol TUTOR vencido'],
    ['tutor', 'tutPaso2', 403, 'el paso actual es del DIRECTOR'],
    ['tutor', 'observada', 403, 'observada: espera correccion, no firma'],
    ['docente', 'tutPaso1', 403, 'paso TUTOR de otro responsable'],
    ['docente', 'tutConDocente', 200, 'responsable con rol DOCENTE en un paso TUTOR'],
    ['tutor', 'docConTutor', 200, 'responsable con rol TUTOR en un paso DOCENTE'],

    // DIRECTOR: cualquiera con el rol
    ['director', 'tutPaso2', 200, 'paso DIRECTOR'],
    ['docenteDirector', 'tutPaso2', 200, 'firma como DIRECTOR'],
    ['director', 'tutPaso1', 403, 'aun no llega a su paso'],
    ['director', 'aprobada', 403, 'ya no esta en revision'],

    // Roles sin paso en la cadena
    ['decano', 'tutPaso2', 403, 'DECANO no esta en la cadena'],
    ['secretaria', 'tutPaso1', 403, 'SECRETARIA no esta en la cadena'],
    ['promotor', 'docPaso1', 403, 'PROMOTOR no esta en la cadena'],
    ['admin', 'tutPaso1', 403, 'ADMIN no salta las reglas'],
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
    expect((await request(app).get(`/solicitudes/${solicitudes.docPaso1}`)).status).toBe(401);
    const invalido = await request(app)
      .get('/solicitudes/abc')
      .set('Authorization', tokens.director);
    expect(invalido.status).toBe(400);
  });
});

describe('docente responsable obligatorio al enviar (trigger)', () => {
  const crear = (tipo: keyof typeof tipos, estado: EstadoSolicitud, codigo: string) =>
    prisma.solicitud.create({
      data: {
        codigo,
        tipoTramiteId: tipos[tipo],
        solicitanteId: personas.estudiante.id,
        estado,
        pasoActual: estado === 'BORRADOR' ? null : 1,
      },
    });

  it('rechaza enviar sin responsable si la cadena tiene paso TUTOR o DOCENTE', async () => {
    await expect(crear('CON_TUTOR', 'ENVIADA', 'T-1')).rejects.toThrow(/docente responsable/);
    await expect(crear('CON_DOCENTE', 'ENVIADA', 'T-2')).rejects.toThrow(/docente responsable/);
  });

  it('en BORRADOR es opcional, pero no se puede pasar a ENVIADA sin el', async () => {
    const { id } = await crear('CON_TUTOR', 'BORRADOR', 'T-3');
    await expect(
      prisma.solicitud.update({ where: { id }, data: { estado: 'ENVIADA', pasoActual: 1 } }),
    ).rejects.toThrow(/docente responsable/);

    await prisma.solicitud.update({
      where: { id },
      data: { estado: 'ENVIADA', pasoActual: 1, docenteResponsableId: personas.tutor.id },
    });
  });

  it('al enviar, el responsable debe tener rol DOCENTE o TUTOR vigente', async () => {
    const enviar = (codigo: string, responsable: Persona) =>
      prisma.solicitud.create({
        data: {
          codigo,
          tipoTramiteId: tipos.CON_TUTOR,
          solicitanteId: personas.estudiante.id,
          docenteResponsableId: personas[responsable].id,
          estado: 'ENVIADA',
          pasoActual: 1,
        },
      });
    await expect(enviar('T-5', 'director')).rejects.toThrow(/no tiene rol DOCENTE o TUTOR/);
    await expect(enviar('T-6', 'tutorVencido')).rejects.toThrow(/no tiene rol DOCENTE o TUTOR/);
    await expect(enviar('T-7', 'docente')).resolves.toBeDefined(); // DOCENTE en cadena TUTOR
  });

  it('que el rol venza despues de enviar no bloquea el resto del tramite', async () => {
    await expect(
      prisma.solicitud.update({
        where: { id: solicitudes.tutVencido },
        data: { estado: 'EN_REVISION' },
      }),
    ).resolves.toBeDefined();
  });

  it('una cadena sin TUTOR ni DOCENTE no lo exige', async () => {
    await expect(crear('SOLO_DIRECTOR', 'ENVIADA', 'T-4')).resolves.toMatchObject({
      docenteResponsableId: null,
    });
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
    expect((await pedir(`/solicitudes/${solicitudes.docPaso1}`, persona)).status).toBe(esperado);
  });
});
