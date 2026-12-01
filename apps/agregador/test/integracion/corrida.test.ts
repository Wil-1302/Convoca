import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { crearPrisma } from '../../src/bd.js';
import { correr, type FabricaFuente } from '../../src/corrida.js';
import { crearFuenteDevpost } from '../../src/fuentes/devpost.js';
import type { EventoCrudo } from '../../src/tipos.js';
import { clienteDeFixtures, respuestasDevpost } from '../ayudantes.js';

const prisma = crearPrisma(process.env.DATABASE_URL ?? '');
afterAll(() => prisma.$disconnect());

async function limpiarBase(): Promise<void> {
  const [{ base } = { base: '' }] = await prisma.$queryRaw<
    { base: string }[]
  >`SELECT current_database() AS base`;
  if (!base.endsWith('_test')) throw new Error(`Se nego a vaciar "${base}"`);
  const tablas = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(
    `TRUNCATE ${tablas.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`,
  );
}

// Fuente de prueba cuyo contenido cambia entre corridas.
let contenido: EventoCrudo[] = [];
const prueba: FabricaFuente = () => ({
  codigo: 'prueba',
  nombre: 'Prueba',
  obtener: () => Promise.resolve(contenido),
});
const rota: FabricaFuente = () => ({
  codigo: 'rota',
  nombre: 'Rota',
  obtener: () => Promise.reject(new Error('HTTP 503 en https://rota.example/eventos')),
});
const FUENTES = { devpost: crearFuenteDevpost, prueba, rota };

async function fuente(codigo: string, autoVerificar = false) {
  return prisma.fuenteExterna.create({
    data: { codigo, nombre: codigo, tipo: 'API', url: `https://${codigo}.example`, autoVerificar },
  });
}

const corrida = (opciones: { soloCodigo?: string; dryRun?: boolean } = {}) =>
  correr({ prisma, http: clienteDeFixtures(respuestasDevpost()), fuentes: FUENTES, ...opciones });

const crudo = (ref: string, cambios: Partial<EventoCrudo> = {}): EventoCrudo => ({
  ref,
  titulo: `Evento ${ref}`,
  descripcion: 'Version 1',
  inicio: '2027-05-01',
  fin: '2027-05-02',
  online: true,
  etiquetas: ['Minería'],
  ...cambios,
});

beforeEach(async () => {
  await limpiarBase();
  contenido = [];
});

describe('corrida con la fuente devpost (fixtures reales)', () => {
  it('crea los eventos alcanzables y una segunda corrida no duplica nada', async () => {
    const devpost = await fuente('devpost', true);

    const [primera] = await corrida();
    expect(primera).toMatchObject({ nuevos: 24, actualizados: 0, sinCambios: 0, errores: 0 });
    expect(await prisma.evento.count()).toBe(24);

    const [segunda] = await corrida();
    expect(segunda).toMatchObject({ nuevos: 0, actualizados: 0, sinCambios: 24, errores: 0 });
    expect(await prisma.evento.count()).toBe(24);

    const evento = await prisma.evento.findUniqueOrThrow({
      where: { fuenteId_fuenteExternaRef: { fuenteId: devpost.id, fuenteExternaRef: '30455' } },
      include: { etiquetas: { include: { etiqueta: true } } },
    });
    expect(evento).toMatchObject({
      titulo: 'Cosmo Hacks 2026',
      estado: 'VERIFICADO', // fuente con autoVerificar
      verificadoPorId: null,
      creadoPorId: null,
      modalidad: 'VIRTUAL',
      urlOficial: 'https://cosmohacks.devpost.com/',
    });
    expect(evento.fechaInicio.toISOString()).toBe('2026-12-19T05:00:00.000Z');
    expect(evento.etiquetas.map((e) => e.etiqueta.nombre).sort()).toEqual([
      'educacion',
      'para principiantes',
    ]);

    const fila = await prisma.fuenteExterna.findUniqueOrThrow({ where: { id: devpost.id } });
    expect(fila.ultimaCorrida).not.toBeNull();
    expect(fila.ultimoError).toBeNull();
  });

  it('sin autoVerificar los eventos nacen PENDIENTE', async () => {
    await fuente('devpost', false);
    await corrida();
    expect(await prisma.evento.count({ where: { estado: 'PENDIENTE' } })).toBe(24);
  });

  it('--dry-run cuenta lo que haria pero no escribe nada', async () => {
    const devpost = await fuente('devpost', true);
    const [resumen] = await corrida({ dryRun: true });
    expect(resumen?.nuevos).toBe(24);
    expect(await prisma.evento.count()).toBe(0);
    expect(
      (await prisma.fuenteExterna.findUniqueOrThrow({ where: { id: devpost.id } })).ultimaCorrida,
    ).toBeNull();
  });
});

describe('deduplicacion y actualizacion', () => {
  it('un ref repetido en la misma corrida da un solo evento', async () => {
    await fuente('prueba');
    contenido = [crudo('1'), crudo('1', { descripcion: 'Version 2' })];
    const [resumen] = await corrida();
    expect(resumen?.nuevos).toBe(1);
    const eventos = await prisma.evento.findMany();
    expect(eventos).toHaveLength(1);
    expect(eventos[0]?.descripcion).toBe('Version 2'); // vale la ultima aparicion
  });

  it('el mismo ref en otra fuente es otro evento', async () => {
    await fuente('prueba');
    const otra = await fuente('otra');
    contenido = [crudo('1')];
    await correr({
      prisma,
      http: clienteDeFixtures({}),
      fuentes: { prueba, otra: prueba },
    });
    expect(await prisma.evento.count()).toBe(2);
    expect(await prisma.evento.count({ where: { fuenteId: otra.id } })).toBe(1);
  });

  it('si el contenido cambia, actualiza solo fechas, cierre y descripcion', async () => {
    await fuente('prueba');
    contenido = [crudo('1')];
    await corrida();

    contenido = [
      crudo('1', {
        titulo: 'Titulo nuevo que no se aplica',
        descripcion: 'Version 2',
        inicio: '2027-06-01',
        fin: '2027-06-03',
        cierreInscripcion: '2027-05-25',
        lugar: 'Otra sede',
      }),
    ];
    const [resumen] = await corrida();
    expect(resumen).toMatchObject({ nuevos: 0, actualizados: 1, sinCambios: 0 });

    const evento = await prisma.evento.findFirstOrThrow();
    expect(evento).toMatchObject({
      titulo: 'Evento 1',
      sede: null,
      descripcion: 'Version 2',
    });
    expect(evento.fechaInicio.toISOString()).toBe('2027-06-01T05:00:00.000Z');
    expect(evento.fechaFin.toISOString()).toBe('2027-06-04T04:59:59.999Z');
    expect(evento.inscripcionCierra?.toISOString()).toBe('2027-05-26T04:59:59.999Z');

    // Y con el hash nuevo guardado, la siguiente corrida lo salta.
    expect((await corrida())[0]?.sinCambios).toBe(1);
  });

  it('las etiquetas se normalizan y reutilizan las existentes', async () => {
    await prisma.etiqueta.create({ data: { nombre: 'mineria' } });
    await fuente('prueba');
    contenido = [crudo('1', { etiquetas: ['MINERÍA', 'Nueva Etiqueta'] })];
    await corrida();
    expect(
      (await prisma.etiqueta.findMany({ orderBy: { nombre: 'asc' } })).map((e) => e.nombre),
    ).toEqual(['mineria', 'nueva etiqueta']);
  });
});

describe('aviso a inscritos cuando la fuente cambia las fechas', () => {
  async function eventoConInscritos(estado: 'VERIFICADO' | 'PENDIENTE', inscritos: number) {
    await fuente('prueba', estado === 'VERIFICADO');
    contenido = [crudo('1')];
    await corrida();
    const evento = await prisma.evento.findFirstOrThrow();
    for (let i = 0; i < inscritos; i++) {
      const usuario = await prisma.usuario.create({
        data: { email: `i${i}@convoca.test`, nombres: 'I', apellidos: 'N', passwordHash: 'x' },
      });
      await prisma.inscripcion.create({ data: { eventoId: evento.id, usuarioId: usuario.id } });
    }
    return evento;
  }

  it('VERIFICADO con inscritos: auditoria y un aviso APP por inscrito', async () => {
    const evento = await eventoConInscritos('VERIFICADO', 2);
    contenido = [crudo('1', { inicio: '2027-05-03', fin: '2027-05-04' })];

    const [resumen] = await corrida();
    expect(resumen).toMatchObject({ actualizados: 1, avisados: 2 });

    const avisos = await prisma.notificacion.findMany();
    expect(avisos).toHaveLength(2);
    expect(avisos[0]).toMatchObject({
      canal: 'APP',
      enviadaEn: null,
      titulo: 'Cambio en "Evento 1"',
      enlace: `/eventos/${evento.id}`,
    });
    expect(avisos[0]?.cuerpo).toMatch(/Inicio: .* -> .*/);

    const registro = await prisma.auditoria.findFirstOrThrow({
      where: { accion: 'EVENTO_CAMBIO_LOGISTICA', entidadId: String(evento.id) },
    });
    expect(registro).toMatchObject({
      usuarioId: null, // accion del sistema
      despues: { camposModificados: ['fechaInicio', 'fechaFin'], inscritosAvisados: 2 },
    });
  });

  it('sin inscritos, o si solo cambia la descripcion, no hay aviso', async () => {
    await eventoConInscritos('VERIFICADO', 0);
    contenido = [crudo('1', { inicio: '2027-05-03', fin: '2027-05-04' })];
    expect((await corrida())[0]?.avisados).toBe(0);

    await limpiarBase();
    await eventoConInscritos('VERIFICADO', 1);
    contenido = [crudo('1', { descripcion: 'Version 2' })];
    const [resumen] = await corrida();
    expect(resumen).toMatchObject({ actualizados: 1, avisados: 0 });
    expect(await prisma.notificacion.count()).toBe(0);
    expect(await prisma.auditoria.count({ where: { accion: 'EVENTO_CAMBIO_LOGISTICA' } })).toBe(0);
  });

  it('un evento PENDIENTE no avisa', async () => {
    await eventoConInscritos('PENDIENTE', 1);
    contenido = [crudo('1', { inicio: '2027-05-03', fin: '2027-05-04' })];
    expect((await corrida())[0]?.avisados).toBe(0);
  });

  it('en --dry-run cuenta los avisos pero no los escribe', async () => {
    await eventoConInscritos('VERIFICADO', 1);
    contenido = [crudo('1', { inicio: '2027-05-03', fin: '2027-05-04' })];
    expect((await corrida({ dryRun: true }))[0]?.avisados).toBe(1);
    expect(await prisma.notificacion.count()).toBe(0);
  });
});

describe('respeto de lo editado a mano', () => {
  it('un evento editado por la API (editadoAManoEn) no se vuelve a tocar', async () => {
    await fuente('prueba');
    contenido = [crudo('1')];
    await corrida();
    const { id } = await prisma.evento.findFirstOrThrow();
    await prisma.evento.update({
      where: { id },
      data: { descripcion: 'Corregida por el director', editadoAManoEn: new Date() },
    });

    contenido = [crudo('1', { descripcion: 'Version 2', inicio: '2027-07-01', fin: null })];
    const [resumen] = await corrida();
    expect(resumen).toMatchObject({ actualizados: 0, sinCambios: 1, editadosAMano: 1 });

    const evento = await prisma.evento.findUniqueOrThrow({ where: { id } });
    expect(evento.descripcion).toBe('Corregida por el director');
    expect(evento.fechaInicio.toISOString()).toBe('2027-05-01T05:00:00.000Z');
  });

  it('un evento con creadoPorId (lo creo una persona) tampoco', async () => {
    const fila = await fuente('prueba');
    const usuario = await prisma.usuario.create({
      data: { email: 'a@convoca.test', nombres: 'A', apellidos: 'B', passwordHash: 'x' },
    });
    await prisma.evento.create({
      data: {
        titulo: 'Manual',
        tipo: 'OTRO',
        descripcion: 'Escrita a mano',
        organizador: 'X',
        modalidad: 'VIRTUAL',
        fechaInicio: new Date('2027-05-01T05:00:00Z'),
        fechaFin: new Date('2027-05-02T05:00:00Z'),
        fuenteId: fila.id,
        fuenteExternaRef: '1',
        creadoPorId: usuario.id,
      },
    });
    contenido = [crudo('1')];
    const [resumen] = await corrida();
    expect(resumen?.editadosAMano).toBe(1);
    expect((await prisma.evento.findFirstOrThrow()).descripcion).toBe('Escrita a mano');
  });
});

describe('errores', () => {
  it('una fuente que falla no tumba la corrida', async () => {
    const filaRota = await fuente('rota');
    await fuente('prueba');
    contenido = [crudo('1'), crudo('2')];

    const resumenes = await corrida();
    expect(resumenes.map((r) => [r.codigo, r.nuevos, r.errores, r.fallo])).toEqual([
      ['prueba', 2, 0, null],
      ['rota', 0, 1, 'HTTP 503 en https://rota.example/eventos'],
    ]);
    expect(await prisma.evento.count()).toBe(2);

    const rotaDespues = await prisma.fuenteExterna.findUniqueOrThrow({
      where: { id: filaRota.id },
    });
    expect(rotaDespues.ultimaCorrida).not.toBeNull();
    expect(rotaDespues.ultimoError).toBe('HTTP 503 en https://rota.example/eventos');
  });

  it('un evento invalido cuenta como error y los demas se guardan', async () => {
    await fuente('prueba');
    contenido = [crudo('1'), crudo('2', { inicio: 'Coming soon' }), crudo('3')];
    const [resumen] = await corrida();
    expect(resumen).toMatchObject({ nuevos: 2, errores: 1, fallo: null });
    expect(resumen?.detalles[0]).toContain('[2] fecha invalida');
  });

  it('una fila sin implementacion en src/fuentes queda como fallo', async () => {
    await fuente('fantasma');
    const [resumen] = await corrida();
    expect(resumen?.fallo).toContain('src/fuentes/fantasma.ts');
  });

  it('una fuente inactiva no corre; --fuente con un codigo inactivo da error claro', async () => {
    await prisma.fuenteExterna.create({
      data: { codigo: 'prueba', nombre: 'prueba', tipo: 'API', url: 'https://x', activa: false },
    });
    expect(await corrida()).toEqual([]);
    await expect(corrida({ soloCodigo: 'prueba' })).rejects.toThrow(/no esta activa/);
  });

  it('--fuente corre solo esa', async () => {
    await fuente('rota');
    await fuente('prueba');
    contenido = [crudo('1')];
    const resumenes = await corrida({ soloCodigo: 'prueba' });
    expect(resumenes.map((r) => r.codigo)).toEqual(['prueba']);
  });
});
