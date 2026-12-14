import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { calcularHashFirma } from '../../src/dominio/solicitudes/firma.js';
import { instanteLima } from '../../src/dominio/tiempo-lima.js';
import { desconectarPrisma, prisma } from '../../src/lib/prisma.js';
import {
  tableroComunidad,
  tableroDireccion,
  tableroEstudiante,
  tableroFirmante,
} from '../../src/modulos/tableros/tableros.service.js';
import { appDePruebas, crearUsuario, limpiarBase, tokenPara } from './ayudantes.js';

/**
 * Un semestre pequeno y con fecha fija (hoy = 15 de octubre de 2026, semestre 26B):
 *   - ana (2023) fue a un hackaton de septiembre con permiso APROBADO, con beto (2023)
 *   - ana tiene ademas un congreso RECHAZADO (no cuenta) y un apoyo ENVIADO hace 3 dias
 *   - caro (2024) no fue a nada
 *   - un hackaton de marzo (26A) aprobado para ana: cuenta para insignias, no para el semestre
 *   - un apoyo APROBADO por S/ 640 de los 800 que pidio (lo que suma es lo aprobado)
 * Los periodos 26A y 26B estan cargados en periodos_academicos.
 * Cadena de los tramites de prueba: un solo paso DIRECTOR (sin docente responsable).
 */
const AHORA = instanteLima('2026-10-15', '12:00');
const app = appDePruebas();

let ana: { id: number };
let director: { id: number };
let promotor: { id: number };

async function estudiante(codigo: string, ciclo: number) {
  const u = await crearUsuario(['ESTUDIANTE']);
  await prisma.usuario.update({ where: { id: u.id }, data: { codigoAlumno: codigo, ciclo } });
  return u;
}

beforeAll(async () => {
  await limpiarBase();
  ana = await estudiante('2023200001', 8);
  const beto = await estudiante('2023200002', 8);
  await estudiante('2024200001', 6); // caro
  await prisma.periodoAcademico.createMany({
    data: [
      { nombre: '26A', inicio: new Date('2026-03-16'), fin: new Date('2026-07-31') },
      { nombre: '26B', inicio: new Date('2026-08-01'), fin: new Date('2026-12-31') },
    ],
  });
  director = await crearUsuario(['DIRECTOR']);
  promotor = await crearUsuario(['PROMOTOR']);

  const tipo = (codigo: string, permiteMonto = false) =>
    prisma.tipoTramite.create({
      data: {
        codigo,
        nombre: codigo,
        descripcion: '-',
        esquemaCampos: [],
        esGrupal: true,
        permiteMonto,
        pasos: { create: [{ orden: 1, rolAprobador: 'DIRECTOR', diasLimite: 5 }] },
      },
    });
  const permiso = await tipo('PERMISO');
  const apoyo = await tipo('APOYO', true);

  const evento = (
    titulo: string,
    tipoEvento: 'HACKATON' | 'CONGRESO',
    dia: string,
    cierre?: string,
  ) =>
    prisma.evento.create({
      data: {
        titulo,
        tipo: tipoEvento,
        descripcion: '-',
        organizador: '-',
        modalidad: 'PRESENCIAL',
        fechaInicio: instanteLima(dia, '09:00'),
        fechaFin: instanteLima(dia, '18:00'),
        inscripcionCierra: cierre ? instanteLima(cierre, '23:59') : null,
        estado: 'VERIFICADO',
      },
    });
  const hackSep = await evento('Hackaton de septiembre', 'HACKATON', '2026-09-10');
  const hackMar = await evento('Hackaton de marzo', 'HACKATON', '2026-03-10');
  const congreso = await evento('Congreso de octubre', 'CONGRESO', '2026-10-01');
  await evento('Hackaton de noviembre', 'HACKATON', '2026-11-20', '2026-10-30');

  let numero = 0;
  const solicitud = async (
    tipoTramiteId: number,
    estado: 'APROBADA' | 'RECHAZADA' | 'ENVIADA',
    eventoId: number | null,
    personas: number[],
    enviadaEn: Date,
    extra: { montoSolicitado?: number; montoAprobado?: number } = {},
  ) => {
    numero += 1;
    const abierta = estado === 'ENVIADA';
    const s = await prisma.solicitud.create({
      data: {
        codigo: `PRUEBA-2026-${String(numero).padStart(6, '0')}`,
        tipoTramiteId,
        eventoId,
        solicitanteId: personas[0] ?? ana.id,
        estado,
        pasoActual: abierta ? 1 : null,
        enviadaEn,
        pasoIniciadoEn: abierta ? enviadaEn : null,
        ...extra,
        participantes: {
          create: personas.map((usuarioId, i) => ({
            usuarioId,
            rol: i === 0 ? 'LIDER' : 'INTEGRANTE',
            confirmado: true,
          })),
        },
      },
    });
    if (!abierta) {
      const contenido = {
        solicitudId: s.id,
        paso: 1,
        aprobadorId: director.id,
        decision: estado === 'APROBADA' ? ('APROBADA' as const) : ('RECHAZADA' as const),
        comentario: estado === 'APROBADA' ? null : 'No',
        // El director decidio 10 horas despues del envio.
        firmadaEn: new Date(enviadaEn.getTime() + 10 * 3_600_000),
      };
      await prisma.aprobacion.create({
        data: { ...contenido, hashFirma: calcularHashFirma(null, contenido) },
      });
    }
    return s;
  };

  await solicitud(
    permiso.id,
    'APROBADA',
    hackSep.id,
    [ana.id, beto.id],
    instanteLima('2026-09-01', '10:00'),
  );
  await solicitud(
    permiso.id,
    'APROBADA',
    hackMar.id,
    [ana.id],
    instanteLima('2026-03-01', '10:00'),
  );
  await solicitud(
    permiso.id,
    'RECHAZADA',
    congreso.id,
    [ana.id],
    instanteLima('2026-09-20', '10:00'),
  );
  await solicitud(apoyo.id, 'APROBADA', hackSep.id, [ana.id], instanteLima('2026-09-02', '10:00'), {
    montoSolicitado: 800,
    montoAprobado: 640,
  });
  await solicitud(apoyo.id, 'ENVIADA', congreso.id, [ana.id], instanteLima('2026-10-12', '12:00'), {
    montoSolicitado: 500,
  });
  await prisma.presupuesto.create({ data: { periodo: '26B', montoTotal: 10000 } });
}, 30_000);

afterAll(desconectarPrisma);

describe('permisos', () => {
  it('cada tablero es de su rol; comunidad es de todos', async () => {
    const pedir = async (ruta: string, usuario: { id: number }) =>
      (
        await request(app)
          .get(`/api/tableros/${ruta}`)
          .set('Authorization', await tokenPara(usuario))
      ).status;
    expect(await pedir('estudiante', ana)).toBe(200);
    expect(await pedir('direccion', ana)).toBe(403);
    expect(await pedir('firmante', ana)).toBe(403);
    expect(await pedir('direccion', director)).toBe(200);
    expect(await pedir('firmante', director)).toBe(200);
    expect(await pedir('estudiante', promotor)).toBe(403);
    expect(await pedir('comunidad', promotor)).toBe(200);
    expect((await request(app).get('/api/tableros/comunidad')).status).toBe(401);
  });
});

describe('cifras', () => {
  it('estudiante: participaciones del semestre, insignias y su promocion', async () => {
    const t = await tableroEstudiante(
      { id: ana.id, roles: ['ESTUDIANTE'], debeCambiarContrasena: false },
      AHORA,
    );
    expect(t.semestre?.codigo).toBe('26B');
    // El hackaton de septiembre (dos tramites aprobados, una sola participacion); el de
    // marzo es de otro semestre y el congreso fue rechazado.
    expect(t.participaciones).toBe(1);
    expect(t.insignias.map((i) => [i.clave, i.avance])).toEqual([
      ['PRIMER_HACKATON', 1],
      ['PRIMER_CONGRESO', 0],
      ['TRES_EN_SEMESTRE', 1],
    ]);
    expect(t.insignias[0]?.obtenidaEn).toEqual(instanteLima('2026-03-10', '09:00'));
    expect(t.eventos.find((e) => e.titulo === 'Hackaton de septiembre')?.participo).toBe(true);
    expect(t.cierres.map((c) => c.titulo)).toEqual(['Hackaton de noviembre']);
    // Sin la rechazada (ya termino): la enviada y las tres aprobadas.
    expect(t.tramites.map((s) => s.estado)).toEqual([
      'ENVIADA',
      'APROBADA',
      'APROBADA',
      'APROBADA',
    ]);
    expect(t.tramites[0]?.pasos).toEqual([{ orden: 1, rol: 'DIRECTOR', estado: 'actual' }]);
    expect(t.ranking.miPromocion).toBe('2023');
  });

  it('ranking: por promocion, la que mas participa primero, nunca por persona', async () => {
    const { ranking } = await tableroComunidad(
      { id: promotor.id, roles: ['PROMOTOR'], debeCambiarContrasena: false },
      AHORA,
    );
    expect(ranking.filas).toEqual([
      { promocion: '2023', estudiantes: 2, participantes: 2, participaciones: 2 },
      { promocion: '2024', estudiantes: 1, participantes: 0, participaciones: 0 },
    ]);
    expect(ranking.miPromocion).toBeNull();
  });

  it('firmante: pendientes con semaforo, tiempo de respuesta y la semana', async () => {
    const t = await tableroFirmante(
      { id: director.id, roles: ['DIRECTOR'], debeCambiarContrasena: false },
      AHORA,
    );
    // Enviada el lunes 12 a mediodia: el jueves 15 lleva 3 dias habiles, ambar.
    expect(t.pendientes.map((p) => [p.codigo, p.semaforo])).toEqual([
      ['PRUEBA-2026-000005', 'ambar'],
    ]);
    expect(t.respuestaHoras).toBeCloseTo(10, 5);
    expect(t.semana).toHaveLength(7);
    expect(t.semana.at(-1)?.dia).toBe('2026-10-15');
  });

  it('tiempo de respuesta exacto: despues de una observacion cuenta desde el reenvio', async () => {
    const otro = await crearUsuario(['DIRECTOR']);
    const tipoId = (await prisma.tipoTramite.findFirstOrThrow({ where: { codigo: 'PERMISO' } })).id;
    const enviada = instanteLima('2026-10-01', '08:00');
    const hora = (h: number) => new Date(enviada.getTime() + h * 3_600_000);
    const s = await prisma.solicitud.create({
      data: {
        codigo: 'PRUEBA-2026-000099',
        tipoTramiteId: tipoId,
        solicitanteId: ana.id,
        estado: 'APROBADA',
        enviadaEn: enviada,
      },
    });
    // Observo a las 10 h; el estudiante reenvio a las 30 h; aprobo a las 32 h.
    const firmas = [
      { decision: 'OBSERVADA' as const, comentario: 'Falta la carta', firmadaEn: hora(10) },
      { decision: 'APROBADA' as const, comentario: null, firmadaEn: hora(32) },
    ];
    let anterior: string | null = null;
    for (const f of firmas) {
      const contenido = { solicitudId: s.id, paso: 1, aprobadorId: otro.id, ...f };
      anterior = calcularHashFirma(anterior, contenido);
      await prisma.aprobacion.create({ data: { ...contenido, hashFirma: anterior } });
      if (f.decision === 'OBSERVADA') {
        await prisma.reenvio.create({
          data: { solicitudId: s.id, paso: 1, reenviadaEn: hora(30) },
        });
      }
    }
    const t = await tableroFirmante(
      { id: otro.id, roles: ['DIRECTOR'], debeCambiarContrasena: false },
      AHORA,
    );
    // (10 h + 2 h) / 2: la aprobacion cuenta desde el reenvio, no desde la observacion.
    expect(t.respuestaHoras).toBeCloseTo(6, 5);
    expect(t.decisiones90).toBe(2);
  });

  it('direccion: participacion por ciclo, eventos por mes, atascos y apoyo', async () => {
    const t = await tableroDireccion(
      { id: director.id, roles: ['DIRECTOR'], debeCambiarContrasena: false },
      AHORA,
    );
    expect([t.participantes, t.estudiantes]).toEqual([2, 3]);
    expect(t.porCiclo).toEqual([
      { ciclo: 6, estudiantes: 1, participantes: 0 },
      { ciclo: 8, estudiantes: 2, participantes: 2 },
    ]);
    expect(t.eventosPorMes).toEqual([
      { mes: '2026-08', eventos: 0 },
      { mes: '2026-09', eventos: 1 },
      { mes: '2026-10', eventos: 1 },
      { mes: '2026-11', eventos: 1 },
      { mes: '2026-12', eventos: 0 },
    ]);
    expect(t.atascos).toEqual([{ rol: 'DIRECTOR', pendientes: 1, diasPromedio: 3 }]);
    // Lo aprobado (640), no lo solicitado (800).
    expect(t.apoyo).toEqual({ aprobado: '640.00', solicitudes: 1, presupuesto: '10000.00' });
  });

  it('sin un periodo cargado para hoy lo dice y no cuenta el periodo', async () => {
    const enero = instanteLima('2027-01-20', '12:00');
    const d = await tableroDireccion(
      { id: director.id, roles: ['DIRECTOR'], debeCambiarContrasena: false },
      enero,
    );
    expect(d.semestre).toBeNull();
    expect([d.participantes, d.eventosPorMes, d.apoyo.presupuesto]).toEqual([0, [], null]);
    const e = await tableroEstudiante(
      { id: ana.id, roles: ['ESTUDIANTE'], debeCambiarContrasena: false },
      enero,
    );
    expect([e.semestre, e.participaciones, e.ranking.semestre, e.ranking.filas]).toEqual([
      null,
      0,
      null,
      [],
    ]);
    // Las insignias siguen: se cuentan por los periodos en que cayo cada evento.
    expect(e.insignias[0]?.avance).toBe(1);
  });
});
