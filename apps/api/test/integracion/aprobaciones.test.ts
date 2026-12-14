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
  'estudiante' | 'companero' | 'ajeno' | 'tutor' | 'tutor2' | 'director' | 'decano' | 'secretaria';
const personas = {} as Record<Persona, { id: number }>;
const tokens = {} as Record<Persona, string>;
const tipos = new Map<string, TipoTramitePublico>();
let hackaton = 0;

const pedir = (metodo: 'get' | 'post' | 'patch', ruta: string, persona: Persona) =>
  request(app)[metodo](ruta).set('Authorization', tokens[persona]);

/** Al observar marca el evento: la API exige al menos un campo marcado. */
const decidir = (id: number, persona: Persona, accion: string, comentario?: string) =>
  pedir('post', `/api/solicitudes/${id}/decisiones`, persona).send({
    accion,
    comentario,
    ...(accion === 'OBSERVAR' ? { camposObservados: ['eventoId'] } : {}),
  });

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
    decano: 'DECANO',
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
      periodo: '26B',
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
    data: { usuarioId: personas.estudiante.id, cursoId: curso.id, periodo: '26B' },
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
      titulo: 'Tienes un trámite por revisar',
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
      expect(titulos).toContain(`Tu trámite ${final.codigo} fue aprobado`);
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
    expect(aviso?.titulo).toMatch(/fue rechazado$/);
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
    expect(clases.sinHorario).toBe(0);
  });

  it('sin matricula ni cursos que dicte: sin horario, que no es «ninguna clase»', async () => {
    const id = await hackatonLista();
    const donde = { usuarioId: personas.estudiante.id, estado: 'ACTIVA' as const };
    const matriculas = await prisma.matricula.findMany({ where: donde, select: { id: true } });
    await prisma.matricula.updateMany({ where: donde, data: { estado: 'RETIRADA' } });
    try {
      const clases = (await pedir('get', `/api/solicitudes/${id}/clases-afectadas`, 'estudiante'))
        .body.data as ClasesAfectadas;
      expect(clases.total).toEqual({ clases: 0, cursos: 0 });
      expect(clases.sinHorario).toBe(1);
    } finally {
      await prisma.matricula.updateMany({
        where: { id: { in: matriculas.map((m) => m.id) } },
        data: { estado: 'ACTIVA' },
      });
    }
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

// ===========================================================================

const decidirCon = (id: number, persona: Persona, cuerpo: Record<string, unknown>) =>
  pedir('post', `/api/solicitudes/${id}/decisiones`, persona).send(cuerpo);

describe('observar marcando campos', () => {
  it('guarda los campos con la firma, en el hash, y el estudiante los ve', async () => {
    const id = await hackatonLista();
    await enviar(id);
    const res = await decidirCon(id, 'tutor', {
      accion: 'OBSERVAR',
      comentario: 'Indiquen el reto y adjunten la constancia firmada.',
      camposObservados: ['retoElegido', 'constanciaInscripcion'],
    });
    expect(res.status).toBe(201);
    const detalle = (await pedir('get', `/api/solicitudes/${id}`, 'estudiante')).body
      .data as DetalleSolicitud;
    expect(detalle.firmas.at(-1)?.camposObservados).toEqual([
      'retoElegido',
      'constanciaInscripcion',
    ]);

    const filas = await prisma.aprobacion.findMany({
      where: { solicitudId: id },
      orderBy: { id: 'asc' },
    });
    expect(verificarCadena(filas)).toBeNull();
    // Cambiar los campos marcados rompe la firma.
    expect(verificarCadena(filas.map((f) => ({ ...f, camposObservados: ['otro'] })))).toBe(0);
  });

  it('solo campos del formulario de ese tramite, y solo al observar', async () => {
    const id = await hackatonLista();
    await enviar(id);
    const ajeno = await decidirCon(id, 'tutor', {
      accion: 'OBSERVAR',
      comentario: 'Revisen',
      camposObservados: ['cotizacion'],
    });
    expect(ajeno.status).toBe(400);
    expect(ajeno.body.error.codigo).toBe('CAMPO_DESCONOCIDO');
    const alAprobar = await decidirCon(id, 'tutor', {
      accion: 'APROBAR',
      camposObservados: ['retoElegido'],
    });
    expect(alAprobar.status).toBe(400);
    // Columnas y participantes tambien se pueden marcar.
    const ok = await decidirCon(id, 'tutor', {
      accion: 'OBSERVAR',
      comentario: 'Revisen fechas y equipo',
      camposObservados: ['fechaSalida', 'participantes', 'eventoId'],
    });
    expect(ok.status).toBe(201);
  });

  it('observar sin marcar ningun campo no se acepta, igual que en la pantalla', async () => {
    const id = await hackatonLista();
    await enviar(id);
    const sinCampos = await decidirCon(id, 'tutor', {
      accion: 'OBSERVAR',
      comentario: 'Revisen la solicitud',
    });
    expect(sinCampos.status).toBe(400);
    expect(sinCampos.body.error.codigo).toBe('VALIDACION');
    expect(sinCampos.body.error.detalles).toEqual([
      expect.objectContaining({
        campo: 'camposObservados',
        mensaje: expect.stringMatching(/al menos un campo/),
      }),
    ]);
    // Sigue esperando al tutor: no se guardo ninguna firma.
    expect(await prisma.aprobacion.count({ where: { solicitudId: id } })).toBe(0);
  });

  it('cada reenvio queda registrado con su momento y el paso al que vuelve', async () => {
    const id = await hackatonLista();
    await enviar(id);
    await decidir(id, 'tutor', 'OBSERVAR', 'Falta el reto');
    const antes = Date.now();
    expect((await enviar(id)).status).toBe(200);
    const detalle = (await pedir('get', `/api/solicitudes/${id}`, 'estudiante')).body
      .data as DetalleSolicitud;
    expect(detalle.reenvios).toHaveLength(1);
    expect(detalle.reenvios[0]?.paso).toBe(1);
    expect(new Date(detalle.reenvios[0]?.reenviadaEn ?? 0).getTime()).toBeGreaterThanOrEqual(
      antes - 1000,
    );
    await expect(
      prisma.$executeRaw`DELETE FROM reenvios WHERE solicitud_id = ${id}`,
    ).rejects.toThrow(/solo insercion/);
  });
});

describe('monto aprobado del apoyo economico', () => {
  async function apoyoEnviado(monto = 800): Promise<number> {
    const res = await pedir('post', '/api/solicitudes', 'estudiante').send({
      tipo: 'APOYO_ECONOMICO',
      montoSolicitado: monto,
      datos: { concepto: 'PASAJES', justificacion: 'Pasajes a Lima para la final' },
    });
    if (res.status !== 201) throw new Error(JSON.stringify(res.body));
    const id = (res.body.data as DetalleSolicitud).id;
    const documento = await prisma.documento.create({
      data: { solicitudId: id, tipo: 'ADJUNTO', archivoUrl: `pruebas/${id}.pdf`, hash: 'x' },
    });
    await pedir('patch', `/api/solicitudes/${id}`, 'estudiante').send({
      datos: { cotizacion: documento.id },
    });
    const envio = await enviar(id);
    if (envio.status !== 200) throw new Error(JSON.stringify(envio.body));
    return id;
  }

  it('cada paso fija su monto: no pasa de lo solicitado y los siguientes solo lo bajan', async () => {
    const id = await apoyoEnviado(800);
    const sinMonto = await decidirCon(id, 'director', { accion: 'APROBAR' });
    expect(sinMonto.status).toBe(400);
    expect(sinMonto.body.error.codigo).toBe('MONTO_APROBADO_REQUERIDO');
    const demasiado = await decidirCon(id, 'director', { accion: 'APROBAR', montoAprobado: 900 });
    expect(demasiado.body.error.codigo).toBe('MONTO_EXCEDE');

    expect(
      (await decidirCon(id, 'director', { accion: 'APROBAR', montoAprobado: 700 })).status,
    ).toBe(201);
    let detalle = (await pedir('get', `/api/solicitudes/${id}`, 'estudiante')).body
      .data as DetalleSolicitud;
    expect([detalle.estado, detalle.montoAprobado]).toEqual(['EN_REVISION', '700.00']);

    const sube = await decidirCon(id, 'decano', { accion: 'APROBAR', montoAprobado: 750 });
    expect(sube.status).toBe(400);
    expect(sube.body.error.codigo).toBe('MONTO_EXCEDE');
    expect(
      (await decidirCon(id, 'decano', { accion: 'APROBAR', montoAprobado: 650.5 })).status,
    ).toBe(201);
    detalle = (await pedir('get', `/api/solicitudes/${id}`, 'estudiante')).body
      .data as DetalleSolicitud;
    // El monto final es el de la ultima aprobacion.
    expect([detalle.estado, detalle.montoAprobado]).toEqual(['APROBADA', '650.50']);
    expect(detalle.firmas.map((f) => f.montoAprobado)).toEqual(['700.00', '650.50']);

    const filas = await prisma.aprobacion.findMany({
      where: { solicitudId: id },
      orderBy: { id: 'asc' },
    });
    expect(verificarCadena(filas)).toBeNull();
    expect(
      verificarCadena(filas.map((f, i) => (i === 1 ? { ...f, montoAprobado: '900' } : f))),
    ).toBe(1);
  });

  it('sin monto en un tramite que no lo lleva, y nunca al observar', async () => {
    const hack = await hackatonLista();
    await enviar(hack);
    const res = await decidirCon(hack, 'tutor', { accion: 'APROBAR', montoAprobado: 100 });
    expect(res.body.error.codigo).toBe('MONTO_NO_PERMITIDO');
    const apoyo = await apoyoEnviado();
    const observar = await decidirCon(apoyo, 'director', {
      accion: 'OBSERVAR',
      comentario: 'Falta la proforma',
      montoAprobado: 100,
    });
    expect(observar.status).toBe(400);
  });
});

describe('bandeja: contador y datos para filtrar', () => {
  it('cuenta lo que espera mi firma y los eventos por verificar', async () => {
    const id = await hackatonLista();
    await enviar(id);
    const tutor = (await pedir('get', '/api/bandeja/pendientes', 'tutor')).body.data as {
      solicitudes: number;
      eventos: number;
    };
    const bandeja = await bandejaDe('tutor');
    expect(tutor.solicitudes).toBe(bandeja.solicitudes.length);
    // El tutor no verifica eventos; dirección sí.
    expect(tutor.eventos).toBe(0);
    const director = (await pedir('get', '/api/bandeja/pendientes', 'director')).body.data as {
      eventos: number;
    };
    expect(director.eventos).toBeGreaterThan(0);

    const fila = bandeja.solicitudes.find((s) => s.id === id);
    expect(fila?.paraCuando).toBe('2026-12-14');
    expect(fila).toHaveProperty('codigoAlumno');
  });
});
