import type {
  Bandeja,
  ClasesAfectadas,
  DetalleSolicitud,
  ListaAvisos,
  TipoTramitePublico,
} from '@convoca/compartido';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { desconectarSemilla, sembrarTramites } from '../../prisma/seed.js';
import { verificarCadena } from '../../src/dominio/solicitudes/firma.js';
import { instanteLima } from '../../src/dominio/tiempo-lima.js';
import { vencerPasosOpcionales } from '../../src/modulos/aprobaciones/aprobaciones.service.js';
import { desconectarPrisma, prisma } from '../../src/lib/prisma.js';
import { appDePruebas, crearUsuario, limpiarBase, tokenPara } from './ayudantes.js';

const app = appDePruebas();

type Persona =
  'estudiante' | 'companero' | 'ajeno' | 'tutor' | 'tutor2' | 'director' | 'secretaria';
const personas = {} as Record<Persona, { id: number }>;
const tokens = {} as Record<Persona, string>;
const tipos = new Map<string, TipoTramitePublico>();
let hackaton = 0;

const pedir = (metodo: 'get' | 'post' | 'patch', ruta: string, persona: Persona) =>
  request(app)[metodo](ruta).set('Authorization', tokens[persona]);

const decidir = (id: number, persona: Persona, accion: string, comentario?: string) =>
  pedir('post', `/api/solicitudes/${id}/decisiones`, persona).send({ accion, comentario });

const enviar = (id: number, persona: Persona = 'estudiante') =>
  pedir('post', `/api/solicitudes/${id}/enviar`, persona);

async function avisosDe(persona: Persona): Promise<ListaAvisos> {
  return (await pedir('get', '/api/avisos', persona)).body.data as ListaAvisos;
}

async function bandejaDe(persona: Persona): Promise<Bandeja> {
  return (await pedir('get', '/api/bandeja', persona)).body.data as Bandeja;
}

/** Una solicitud HACKATON en BORRADOR, lista para enviar (con su adjunto obligatorio). */
async function hackatonLista(cambios: Record<string, unknown> = {}): Promise<number> {
  const res = await pedir('post', '/api/solicitudes', 'estudiante').send({
    tipo: 'HACKATON',
    eventoId: hackaton,
    docenteResponsableId: personas.tutor.id,
    fechaSalida: '2026-12-14',
    fechaRetorno: '2026-12-16',
    datos: { nombreEquipo: 'Los Andinos', requiereJustificacion: 'SI' },
    ...cambios,
  });
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  const id = (res.body.data as DetalleSolicitud).id;
  const documento = await prisma.documento.create({
    data: { solicitudId: id, tipo: 'ADJUNTO', archivoUrl: `pruebas/${id}.pdf`, hash: 'x' },
  });
  await pedir('patch', `/api/solicitudes/${id}`, 'estudiante').send({
    datos: { constanciaInscripcion: documento.id },
  });
  return id;
}

beforeAll(async () => {
  await limpiarBase();
  await sembrarTramites();

  const roles = {
    estudiante: 'ESTUDIANTE',
    companero: 'ESTUDIANTE',
    ajeno: 'ESTUDIANTE',
    tutor: 'TUTOR',
    tutor2: 'TUTOR',
    director: 'DIRECTOR',
    secretaria: 'SECRETARIA',
  } as const;
  for (const [nombre, rol] of Object.entries(roles) as [Persona, (typeof roles)[Persona]][]) {
    personas[nombre] = await crearUsuario([rol]);
    tokens[nombre] = await tokenPara(personas[nombre]);
  }

  const evento = (titulo: string, estado: 'VERIFICADO' | 'PENDIENTE') =>
    prisma.evento.create({
      data: {
        titulo,
        tipo: 'HACKATON',
        descripcion: '-',
        organizador: '-',
        modalidad: 'PRESENCIAL',
        fechaInicio: instanteLima('2026-12-14', '09:00'),
        fechaFin: instanteLima('2026-12-15', '18:00'),
        estado,
      },
    });
  hackaton = (await evento('Hackaton Andina', 'VERIFICADO')).id;
  await evento('Congreso por verificar', 'PENDIENTE');

  // El estudiante lleva un curso del tutor: lunes y miercoles de 08:00 a 10:00.
  const curso = await prisma.curso.create({
    data: {
      codigo: 'SIS-701',
      nombre: 'Ingenieria de Software',
      ciclo: 7,
      creditos: 4,
      docenteId: personas.tutor.id,
      periodo: '2026-II',
      horarios: {
        create: [1, 3].map((diaSemana) => ({
          diaSemana,
          horaInicio: new Date('1970-01-01T08:00:00Z'),
          horaFin: new Date('1970-01-01T10:00:00Z'),
          aula: 'A-101',
        })),
      },
    },
  });
  await prisma.matricula.create({
    data: { usuarioId: personas.estudiante.id, cursoId: curso.id, periodo: '2026-II' },
  });

  const catalogo = await pedir('get', '/api/tipos-tramite', 'estudiante');
  for (const tipo of catalogo.body.data as TipoTramitePublico[]) tipos.set(tipo.codigo, tipo);
});

afterAll(async () => {
  await desconectarPrisma();
  await desconectarSemilla();
});

// ===========================================================================

describe('enviar', () => {
  it('BORRADOR -> ENVIADA en el primer paso; avisa al docente responsable', async () => {
    const id = await hackatonLista();
    const res = await enviar(id);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data).toMatchObject({ estado: 'ENVIADA', pasoActual: 1 });
    expect(res.body.data.enviadaEn).not.toBeNull();
    expect(res.body.data.pasoIniciadoEn).not.toBeNull();

    const avisos = await avisosDe('tutor');
    expect(avisos.avisos[0]).toMatchObject({
      titulo: 'Tienes una solicitud por revisar',
      enlace: `/bandeja/${id}`,
      leida: false,
    });
    // tutor2 no es el responsable: no se entera.
    expect((await avisosDe('tutor2')).avisos).toHaveLength(0);
  });

  it('valida el formulario completo: sin fechas da 400 FECHAS_REQUERIDAS', async () => {
    const id = await hackatonLista({ fechaSalida: null, fechaRetorno: null });
    const res = await enviar(id);
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('FECHAS_REQUERIDAS');
  });

  it('solo el solicitante: otro participante 403, un ajeno 404; enviada otra vez 409', async () => {
    const id = await hackatonLista();
    await pedir('post', `/api/solicitudes/${id}/participantes`, 'estudiante').send({
      usuarioId: personas.companero.id,
    });
    expect((await enviar(id, 'companero')).status).toBe(403);
    expect((await enviar(id, 'ajeno')).status).toBe(404);
    expect((await enviar(id)).status).toBe(200);
    const otraVez = await enviar(id);
    expect(otraVez.status).toBe(409);
    expect(otraVez.body.error.codigo).toBe('ESTADO_NO_EDITABLE');
  });

  it('un tramite que no pide fechas las rechaza al crear', async () => {
    const res = await pedir('post', '/api/solicitudes', 'estudiante').send({
      tipo: 'MOVILIDAD',
      fechaSalida: '2026-12-14',
      datos: {},
    });
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('FECHAS_NO_PERMITIDAS');
  });
});

describe('recorrido feliz: TUTOR -> DIRECTOR', () => {
  it('cada firma avanza un paso hasta APROBADA y avisa a cada uno', async () => {
    const id = await hackatonLista();
    await pedir('post', `/api/solicitudes/${id}/participantes`, 'estudiante').send({
      usuarioId: personas.companero.id,
    });
    await enviar(id);

    // Paso 1: solo el tutor responsable lo tiene en su bandeja.
    expect((await bandejaDe('tutor')).solicitudes.map((s) => s.id)).toContain(id);
    expect((await bandejaDe('tutor2')).solicitudes.map((s) => s.id)).not.toContain(id);
    expect((await bandejaDe('director')).solicitudes.map((s) => s.id)).not.toContain(id);

    const primera = await decidir(id, 'tutor', 'APROBAR');
    expect(primera.status, JSON.stringify(primera.body)).toBe(201);
    expect(primera.body.data).toMatchObject({ estado: 'EN_REVISION', pasoActual: 2 });

    // Paso 2: ahora es de dirección.
    expect((await bandejaDe('tutor')).solicitudes.map((s) => s.id)).not.toContain(id);
    const deDireccion = (await bandejaDe('director')).solicitudes.find((s) => s.id === id);
    expect(deDireccion).toMatchObject({
      paso: { rolAprobador: 'DIRECTOR', obligatorio: true, diasLimite: 3 },
      participantes: 2,
      solicitante: { id: personas.estudiante.id },
    });
    expect(deDireccion?.venceEn).not.toBeNull();
    expect((await avisosDe('director')).avisos[0]?.enlace).toBe(`/bandeja/${id}`);

    const segunda = await decidir(id, 'director', 'APROBAR', 'Exito, equipo');
    expect(segunda.status).toBe(201);
    const final = segunda.body.data as DetalleSolicitud;
    expect(final).toMatchObject({ estado: 'APROBADA', pasoActual: null, pasoIniciadoEn: null });
    expect(final.firmas).toMatchObject([
      { paso: 1, decision: 'APROBADA', aprobador: { id: personas.tutor.id }, comentario: null },
      {
        paso: 2,
        decision: 'APROBADA',
        aprobador: { id: personas.director.id },
        comentario: 'Exito, equipo',
      },
    ]);

    // Los dos participantes se enteran de la aprobación final.
    for (const persona of ['estudiante', 'companero'] as const) {
      const titulos = (await avisosDe(persona)).avisos.map((a) => a.titulo);
      expect(titulos).toContain(`Tu solicitud ${final.codigo} fue aprobada`);
    }
  });
});

describe('observar y reenviar', () => {
  it('observar exige comentario; el estudiante corrige, reenvia y vuelve al mismo paso', async () => {
    const id = await hackatonLista();
    await enviar(id);
    await decidir(id, 'tutor', 'APROBAR');

    const sinComentario = await decidir(id, 'director', 'OBSERVAR', '   ');
    expect(sinComentario.status).toBe(400);

    const observada = await decidir(id, 'director', 'OBSERVAR', 'Adjunta la carta del equipo');
    expect(observada.body.data).toMatchObject({ estado: 'OBSERVADA', pasoActual: 2 });
    const aviso = (await avisosDe('estudiante')).avisos[0];
    expect(aviso?.titulo).toMatch(/tiene observaciones$/);
    expect(aviso?.cuerpo).toContain('Adjunta la carta del equipo');
    expect(aviso?.enlace).toBe(`/tramites/${id}`);
    // Mientras esta observada no esta en ninguna bandeja.
    expect((await bandejaDe('director')).solicitudes.map((s) => s.id)).not.toContain(id);

    const corregida = await pedir('patch', `/api/solicitudes/${id}`, 'estudiante').send({
      datos: { propuesta: 'Ahora con carta' },
    });
    expect(corregida.status).toBe(200);
    const reenviada = await enviar(id);
    expect(reenviada.body.data).toMatchObject({ estado: 'EN_REVISION', pasoActual: 2 });
    expect((await bandejaDe('director')).solicitudes.map((s) => s.id)).toContain(id);

    const aprobada = await decidir(id, 'director', 'APROBAR');
    expect(aprobada.body.data.estado).toBe('APROBADA');
    expect((aprobada.body.data as DetalleSolicitud).firmas.map((f) => f.decision)).toEqual([
      'APROBADA',
      'OBSERVADA',
      'APROBADA',
    ]);
  });
});

describe('rechazar', () => {
  it('exige comentario y termina la solicitud: ya no se puede reenviar', async () => {
    const id = await hackatonLista();
    await enviar(id);
    expect((await decidir(id, 'tutor', 'RECHAZAR')).status).toBe(400);
    const res = await decidir(id, 'tutor', 'RECHAZAR', 'El evento no es pertinente');
    expect(res.body.data).toMatchObject({ estado: 'RECHAZADA', pasoActual: null });
    expect((await enviar(id)).status).toBe(409);
    const aviso = (await avisosDe('estudiante')).avisos[0];
    expect(aviso?.titulo).toMatch(/fue rechazada$/);
  });
});

describe('quien puede decidir', () => {
  it('sin que te toque: 403 (dirección antes de su paso, el propio estudiante)', async () => {
    const id = await hackatonLista();
    await enviar(id);
    for (const persona of ['director', 'estudiante'] as const) {
      const res = await decidir(id, persona, 'APROBAR');
      expect(res.status, persona).toBe(403);
    }
  });

  it('quien no ve la solicitud recibe 404', async () => {
    const id = await hackatonLista();
    await enviar(id);
    expect((await decidir(id, 'tutor2', 'APROBAR')).status).toBe(404);
    expect((await decidir(id, 'ajeno', 'APROBAR')).status).toBe(404);
    expect((await decidir(999_999, 'tutor', 'APROBAR')).status).toBe(404);
  });

  it('decidir dos veces: 409', async () => {
    const id = await hackatonLista();
    await enviar(id);
    expect((await decidir(id, 'tutor', 'APROBAR')).status).toBe(201);
    const otraVez = await decidir(id, 'tutor', 'APROBAR');
    expect(otraVez.status).toBe(409);
    expect(otraVez.body.error.codigo).toBe('YA_DECIDIDA');
  });

  it('dos decisiones simultaneas del mismo paso: una gana y la otra recibe 409', async () => {
    const id = await hackatonLista();
    await enviar(id);
    const respuestas = await Promise.all([
      decidir(id, 'tutor', 'APROBAR'),
      decidir(id, 'tutor', 'OBSERVAR', 'Revisa el equipo'),
    ]);
    expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await prisma.aprobacion.count({ where: { solicitudId: id } })).toBe(1);
  });

  it('una accion desconocida da 400', async () => {
    const id = await hackatonLista();
    await enviar(id);
    expect((await decidir(id, 'tutor', 'FIRMAR')).status).toBe(400);
  });
});

describe('pasos opcionales', () => {
  it('si vence el plazo sin decision, el sistema lo omite y la solicitud avanza', async () => {
    const tipo = await prisma.tipoTramite.create({
      data: {
        codigo: 'CON_OPCIONAL',
        nombre: 'Tramite con visto bueno opcional',
        descripcion: '-',
        esquemaCampos: [],
        pasos: {
          create: [
            { orden: 1, rolAprobador: 'SECRETARIA', obligatorio: false, diasLimite: 2 },
            { orden: 2, rolAprobador: 'DIRECTOR', obligatorio: true, diasLimite: 3 },
          ],
        },
      },
    });
    const creada = await pedir('post', '/api/solicitudes', 'estudiante').send({
      tipo: tipo.codigo,
      datos: {},
    });
    const id = (creada.body.data as DetalleSolicitud).id;
    const enviada = (await enviar(id)).body.data as DetalleSolicitud;

    // El paso opcional se notifica y se ve en la bandeja como cualquier otro.
    expect(enviada).toMatchObject({ estado: 'ENVIADA', pasoActual: 1 });
    expect((await bandejaDe('secretaria')).solicitudes.map((s) => s.id)).toContain(id);
    expect((await avisosDe('secretaria')).avisos[0]?.enlace).toBe(`/bandeja/${id}`);

    // Fijamos el inicio del paso en un lunes para que el plazo sea exacto.
    const lunes = instanteLima('2026-12-14', '10:00');
    await prisma.solicitud.update({ where: { id }, data: { pasoIniciadoEn: lunes } });

    // Un dia habil despues todavia no vence; dos dias habiles despues (miercoles), si.
    expect(await vencerPasosOpcionales(instanteLima('2026-12-15', '10:00'))).toBe(0);
    expect(await vencerPasosOpcionales(instanteLima('2026-12-16', '10:00'))).toBe(1);
    // Correrla otra vez no hace nada: el paso actual ya es el obligatorio.
    expect(await vencerPasosOpcionales(instanteLima('2026-12-30', '10:00'))).toBe(0);

    const detalle = (await pedir('get', `/api/solicitudes/${id}`, 'estudiante')).body
      .data as DetalleSolicitud;
    expect(detalle).toMatchObject({ estado: 'EN_REVISION', pasoActual: 2 });
    expect(detalle.firmas).toEqual([
      expect.objectContaining({ paso: 1, decision: 'OMITIDA', aprobador: null }),
    ]);
    expect(detalle.firmas[0]?.comentario).toContain('2 días hábiles');
    expect((await bandejaDe('director')).solicitudes.map((s) => s.id)).toContain(id);
    expect((await bandejaDe('secretaria')).solicitudes.map((s) => s.id)).not.toContain(id);

    // Un paso obligatorio nunca vence solo.
    expect(await vencerPasosOpcionales(new Date('2030-01-01T00:00:00Z'))).toBe(0);
  });
});

describe('encadenamiento de hashes', () => {
  it('cada firma encadena con la anterior de la misma solicitud', async () => {
    const id = await hackatonLista();
    await enviar(id);
    await decidir(id, 'tutor', 'OBSERVAR', 'Falta el reto');
    await enviar(id);
    await decidir(id, 'tutor', 'APROBAR');
    await decidir(id, 'director', 'APROBAR');

    const filas = await prisma.aprobacion.findMany({
      where: { solicitudId: id },
      orderBy: { id: 'asc' },
    });
    expect(filas).toHaveLength(3);
    expect(verificarCadena(filas)).toBeNull();
    expect(new Set(filas.map((f) => f.hashFirma)).size).toBe(3);

    // Cambiar cualquier dato de una firma rompe la cadena desde ahi.
    const alterada = filas.map((f, i) => (i === 0 ? { ...f, comentario: 'Todo ok' } : f));
    expect(verificarCadena(alterada)).toBe(0);
  });
});

describe('bandeja de dirección', () => {
  it('incluye los eventos PENDIENTES de verificar; los demas no los ven', async () => {
    expect((await bandejaDe('director')).eventos.map((e) => e.titulo)).toEqual([
      'Congreso por verificar',
    ]);
    expect((await bandejaDe('tutor')).eventos).toEqual([]);
  });

  it('exige sesion', async () => {
    expect((await request(app).get('/api/bandeja')).status).toBe(401);
  });
});

describe('avisos', () => {
  it('lista los mios, no leidos primero; marcar uno como leido; el ajeno da 404', async () => {
    const antes = await avisosDe('tutor');
    expect(antes.noLeidos).toBeGreaterThan(0);
    const primero = antes.avisos[0];
    if (!primero) throw new Error('El tutor deberia tener avisos');

    const leido = await pedir('post', `/api/avisos/${primero.id}/leido`, 'tutor');
    expect(leido.status).toBe(200);
    expect(leido.body.data.leida).toBe(true);

    const despues = await avisosDe('tutor');
    expect(despues.noLeidos).toBe(antes.noLeidos - 1);
    // El leido pasa al final del grupo de no leidos.
    const indiceLeido = despues.avisos.findIndex((a) => a.id === primero.id);
    expect(despues.avisos.slice(0, indiceLeido).every((a) => !a.leida)).toBe(true);

    expect((await pedir('post', `/api/avisos/${primero.id}/leido`, 'ajeno')).status).toBe(404);
  });
});

describe('GET /api/solicitudes/:id/clases-afectadas', () => {
  it('cruza el horario con fechaSalida-fechaRetorno (dias completos en Lima)', async () => {
    const id = await hackatonLista();
    const res = await pedir('get', `/api/solicitudes/${id}/clases-afectadas`, 'estudiante');
    expect(res.status).toBe(200);
    const clases = res.body.data as ClasesAfectadas;
    expect(clases.origen).toBe('SOLICITUD');
    // Lunes 14 a miercoles 16: SIS-701 el lunes y el miercoles.
    expect(clases.participantes[0]?.clases.map((c) => `${c.fecha} ${c.horaInicio}`)).toEqual([
      '2026-12-14 08:00',
      '2026-12-16 08:00',
    ]);
    expect(clases.participantes[0]?.clases[0]).toMatchObject({
      curso: { codigo: 'SIS-701' },
      docente: { id: personas.tutor.id },
      horaFin: '10:00',
    });
    expect(clases.total).toEqual({ clases: 2, cursos: 1 });
  });

  it('sin fechas de la solicitud usa las del evento', async () => {
    const id = await hackatonLista({ fechaSalida: null, fechaRetorno: null });
    const clases = (await pedir('get', `/api/solicitudes/${id}/clases-afectadas`, 'estudiante'))
      .body.data as ClasesAfectadas;
    // El evento va del lunes 09:00 al martes 18:00: solo la clase del lunes (a medias).
    expect(clases.origen).toBe('EVENTO');
    expect(clases.total).toEqual({ clases: 1, cursos: 1 });
  });

  it('la ven los participantes y quienes firman la cadena; el resto 404 o 403', async () => {
    const id = await hackatonLista();
    const ruta = `/api/solicitudes/${id}/clases-afectadas`;
    // En BORRADOR nadie de la cadena la ve todavia.
    expect((await pedir('get', ruta, 'tutor')).status).toBe(404);
    await enviar(id);
    expect((await pedir('get', ruta, 'tutor')).status).toBe(200);
    // Dirección firma el paso 2: la ve antes de que le toque.
    expect((await pedir('get', ruta, 'director')).status).toBe(200);
    expect((await pedir('get', ruta, 'tutor2')).status).toBe(404);
    expect((await pedir('get', ruta, 'ajeno')).status).toBe(404);
  });

  it('dirección ve una solicitud que no pasa por ella, pero no sus clases (403)', async () => {
    const res = await pedir('post', '/api/solicitudes', 'estudiante').send({
      tipo: 'JUSTIFICACION',
      docenteResponsableId: personas.tutor.id,
      fechaSalida: '2026-12-14',
      fechaRetorno: '2026-12-14',
      datos: {},
    });
    const id = (res.body.data as DetalleSolicitud).id;
    expect((await pedir('get', `/api/solicitudes/${id}`, 'director')).status).toBe(200);
    expect((await pedir('get', `/api/solicitudes/${id}/clases-afectadas`, 'director')).status).toBe(
      403,
    );
  });
});
