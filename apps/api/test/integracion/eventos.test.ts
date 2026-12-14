import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DOMINIOS_IMAGEN_EXTERNA } from '@convoca/compartido';
import type { Prisma, RolUsuario } from '../../src/generated/prisma/client.js';
import type * as ModuloCorreo from '../../src/lib/correo.js';
import type { Correo } from '../../src/lib/correo.js';
import { desconectarPrisma, prisma } from '../../src/lib/prisma.js';
import { appDePruebas, crearUsuario, limpiarBase, tokenPara } from './ayudantes.js';

/** El año que viene: fechas que siempre quedan en el futuro, corra cuando corra. */
const PROXIMO = new Date().getUTCFullYear() + 1;

// MinIO en memoria (como en documentos.test.ts): portadas sin almacen de objetos real.
const almacen = vi.hoisted(() => new Map<string, Buffer>());
vi.mock('../../src/lib/clientes.js', () => ({
  obtenerMinio: () => ({
    putObject: (_bucket: string, clave: string, contenido: Buffer) => {
      almacen.set(clave, contenido);
      return Promise.resolve({ etag: 'x' });
    },
    statObject: (_bucket: string, clave: string) =>
      almacen.has(clave) ? Promise.resolve({ size: 1 }) : Promise.reject(new Error('no existe')),
    getObject: (_bucket: string, clave: string) => {
      const contenido = almacen.get(clave);
      return contenido
        ? Promise.resolve(Readable.from([contenido]))
        : Promise.reject(new Error(`no existe ${clave}`));
    },
  }),
  cerrarClientes: () => Promise.resolve(),
}));

// Los correos quedan en memoria para revisarlos.
const enviados = vi.hoisted((): Correo[] => []);
vi.mock('../../src/lib/correo.js', async () => {
  const real = await vi.importActual<typeof ModuloCorreo>('../../src/lib/correo.js');
  return {
    ...real,
    enviarCorreo: (correo: Correo) => {
      enviados.push(correo);
      return Promise.resolve();
    },
  };
});

const app = appDePruebas();

type Persona = 'estudiante' | 'estudiante2' | 'promotor' | 'docente' | 'director';
const ROLES: Record<Persona, RolUsuario> = {
  estudiante: 'ESTUDIANTE',
  estudiante2: 'ESTUDIANTE',
  promotor: 'PROMOTOR',
  docente: 'DOCENTE',
  director: 'DIRECTOR',
};
const personas = {} as Record<Persona, { id: number }>;
const tokens = {} as Record<Persona, string>;

async function prepararPersonas(): Promise<void> {
  for (const [nombre, rol] of Object.entries(ROLES) as [Persona, RolUsuario][]) {
    personas[nombre] = await crearUsuario([rol]);
    tokens[nombre] = await tokenPara(personas[nombre]);
  }
}

const cuerpoBase = {
  titulo: 'Hackaton de prueba',
  tipo: 'HACKATON',
  descripcion: 'Descripcion',
  organizador: 'Organizador',
  modalidad: 'PRESENCIAL',
  sede: 'Auditorio',
  ciudad: 'Cerro de Pasco',
  fechaInicio: `${PROXIMO}-03-10T13:00:00Z`,
  fechaFin: `${PROXIMO}-03-11T23:00:00Z`,
  inscripcionCierra: `${PROXIMO}-03-01T04:59:59Z`,
};

function crearPorApi(persona: Persona, cambios: Record<string, unknown> = {}): request.Test {
  return request(app)
    .post('/api/eventos')
    .set('Authorization', tokens[persona])
    .send({ ...cuerpoBase, ...cambios });
}

async function crearId(persona: Persona, cambios: Record<string, unknown> = {}): Promise<number> {
  const res = await crearPorApi(persona, cambios);
  if (res.status !== 201) throw new Error(`No se creo el evento: ${JSON.stringify(res.body)}`);
  return res.body.data.id as number;
}

/** Inserta directo en la base (para fechas pasadas o estados exactos). */
async function insertar(datos: Partial<Prisma.EventoUncheckedCreateInput>): Promise<number> {
  const evento = await prisma.evento.create({
    data: {
      titulo: 'Evento',
      tipo: 'HACKATON',
      descripcion: '-',
      organizador: 'Org',
      modalidad: 'PRESENCIAL',
      fechaInicio: new Date(`${PROXIMO}-03-10T13:00:00Z`),
      fechaFin: new Date(`${PROXIMO}-03-11T23:00:00Z`),
      estado: 'VERIFICADO',
      ...datos,
    },
  });
  return evento.id;
}

const pedir = (metodo: 'get' | 'post' | 'patch' | 'delete', ruta: string, persona?: Persona) => {
  const peticion = request(app)[metodo](ruta);
  return persona ? peticion.set('Authorization', tokens[persona]) : peticion;
};

afterAll(desconectarPrisma);

// ===========================================================================
// Filtros
// ===========================================================================

describe('GET /api/eventos: filtros', () => {
  beforeAll(async () => {
    await limpiarBase();
    await prepararPersonas();

    const conEtiquetas = async (
      datos: Partial<Prisma.EventoUncheckedCreateInput>,
      etiquetas: string[],
    ) => {
      const id = await insertar(datos);
      for (const nombre of etiquetas) {
        const etiqueta = await prisma.etiqueta.upsert({
          where: { nombre },
          create: { nombre },
          update: {},
        });
        await prisma.eventoEtiqueta.create({ data: { eventoId: id, etiquetaId: etiqueta.id } });
      }
    };

    await conEtiquetas(
      {
        titulo: 'E1 Hackaton Andina',
        organizador: 'Consorcio Sierra',
        tipo: 'HACKATON',
        modalidad: 'PRESENCIAL',
        costo: null,
        requiereViaje: true,
        otorgaCertificado: true,
        fechaInicio: new Date(`${PROXIMO}-03-01T13:00:00Z`),
        fechaFin: new Date(`${PROXIMO}-03-02T23:00:00Z`),
      },
      ['ia'],
    );
    await conEtiquetas(
      {
        titulo: 'E2 Congreso de Computacion',
        organizador: 'Red Peruana',
        tipo: 'CONGRESO',
        modalidad: 'HIBRIDO',
        costo: 150,
        requiereViaje: true,
        otorgaCertificado: true,
        fechaInicio: new Date(`${PROXIMO}-04-10T13:00:00Z`),
        fechaFin: new Date(`${PROXIMO}-04-12T23:00:00Z`),
      },
      ['investigacion'],
    );
    await conEtiquetas(
      {
        titulo: 'E3 Concurso de Algoritmos',
        organizador: 'ACM UNDAC',
        tipo: 'CONCURSO',
        modalidad: 'VIRTUAL',
        costo: 0,
        requiereViaje: false,
        otorgaCertificado: false,
        fechaInicio: new Date(`${PROXIMO}-05-01T13:00:00Z`),
        fechaFin: new Date(`${PROXIMO}-05-01T23:00:00Z`),
      },
      ['ia', 'software'],
    );
    await conEtiquetas(
      {
        titulo: 'E4 Taller de Rust',
        organizador: 'Comunidad Andina de Software',
        tipo: 'TALLER',
        modalidad: 'VIRTUAL',
        costo: 50,
        requiereViaje: false,
        otorgaCertificado: true,
        fechaInicio: new Date(`${PROXIMO}-06-15T13:00:00Z`),
        fechaFin: new Date(`${PROXIMO}-06-16T23:00:00Z`),
      },
      ['software'],
    );
    await insertar({
      titulo: 'E5 Hackaton pendiente',
      tipo: 'HACKATON',
      modalidad: 'VIRTUAL',
      estado: 'PENDIENTE',
      creadoPorId: personas.estudiante.id,
      fechaInicio: new Date(`${PROXIMO}-03-05T13:00:00Z`),
      fechaFin: new Date(`${PROXIMO}-03-05T23:00:00Z`),
    });
    await insertar({
      titulo: 'E6 Rechazado',
      estado: 'RECHAZADO',
      creadoPorId: personas.estudiante2.id,
      fechaInicio: new Date(`${PROXIMO}-07-01T13:00:00Z`),
      fechaFin: new Date(`${PROXIMO}-07-01T23:00:00Z`),
    });
  });

  async function titulos(consulta: string, persona?: Persona): Promise<string[]> {
    const res = await pedir('get', `/api/eventos?${consulta}`, persona);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return (res.body.data.eventos as { titulo: string }[]).map((e) => e.titulo.slice(0, 2));
  }

  it('sin filtros: solo verificados, por fechaInicio', async () => {
    expect(await titulos('')).toEqual(['E1', 'E2', 'E3', 'E4']);
  });

  it.each([
    ['tipo=HACKATON', ['E1']],
    ['tipos=HACKATON,CONCURSO', ['E1', 'E3']], // el selector de evento de un tramite
    ['modalidad=VIRTUAL', ['E3', 'E4']],
    ['gratuito=true', ['E1', 'E3']], // costo null o 0
    ['gratuito=false', ['E2', 'E4']],
    ['etiqueta=IA', ['E1', 'E3']], // se normaliza igual que al guardar
    ['requiereViaje=true', ['E1', 'E2']],
    ['otorgaCertificado=false', ['E3']],
    [`desde=${PROXIMO}-05-01`, ['E3', 'E4']], // termina ese dia o despues
    [`hasta=${PROXIMO}-04-10`, ['E1', 'E2']], // empieza ese dia o antes
    ['q=andina', ['E1', 'E4']], // titulo u organizador, sin mayusculas
  ])('filtro %s', async (consulta, esperado) => {
    expect(await titulos(consulta)).toEqual(esperado);
  });

  it('soloVerificados=false: anonimo solo verificados, el creador suma los suyos, el docente ve todo', async () => {
    expect(await titulos('soloVerificados=false')).toEqual(['E1', 'E2', 'E3', 'E4']);
    expect(await titulos('soloVerificados=false', 'estudiante')).toEqual([
      'E1',
      'E5',
      'E2',
      'E3',
      'E4',
    ]);
    expect(await titulos('soloVerificados=false', 'docente')).toEqual([
      'E1',
      'E5',
      'E2',
      'E3',
      'E4',
      'E6',
    ]);
  });

  it('dos filtros combinados: modalidad=VIRTUAL y gratuito=false', async () => {
    expect(await titulos('modalidad=VIRTUAL&gratuito=false')).toEqual(['E4']);
  });

  it('dos filtros combinados: etiqueta=software y otorgaCertificado=true', async () => {
    expect(await titulos('etiqueta=Software&otorgaCertificado=true')).toEqual(['E4']);
  });

  it('valida los filtros con zod', async () => {
    for (const consulta of [
      'tipo=FIESTA',
      'gratuito=quizas',
      `desde=${PROXIMO}-13-01`,
      'limite=0',
    ]) {
      const res = await pedir('get', `/api/eventos?${consulta}`);
      expect(res.status, consulta).toBe(400);
    }
    const alReves = await pedir(
      'get',
      `/api/eventos?desde=${PROXIMO}-05-01&hasta=${PROXIMO}-04-01`,
    );
    expect(alReves.status).toBe(400);
  });
});

// ===========================================================================
// Paginado por cursor
// ===========================================================================

describe('GET /api/eventos: paginado por cursor', () => {
  interface Fila {
    id: number;
    fechaInicio: Date;
    inscripcionCierra: Date | null;
  }
  const filas: Fila[] = [];

  beforeAll(async () => {
    await limpiarBase();
    await prepararPersonas();
    // 23 eventos con fechas repetidas a proposito (empates) y algunos sin cierre.
    for (let i = 0; i < 23; i++) {
      const fechaInicio = new Date(Date.UTC(PROXIMO, 2, 1 + (i % 6), 13));
      const inscripcionCierra =
        i % 4 === 0 ? null : new Date(Date.UTC(PROXIMO, 1, 20 + (i % 3), 5));
      const id = await insertar({
        titulo: `P${i}`,
        fechaInicio,
        fechaFin: new Date(fechaInicio.getTime() + 86_400_000),
        inscripcionCierra,
      });
      filas.push({ id, fechaInicio, inscripcionCierra });
    }
  });

  async function recorrer(orden: string, limite: number): Promise<number[][]> {
    const paginas: number[][] = [];
    let cursor: string | null = null;
    do {
      const consulta: string = `orden=${orden}&limite=${limite}${cursor ? `&cursor=${cursor}` : ''}`;
      const res = await pedir('get', `/api/eventos?${consulta}`);
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      paginas.push((res.body.data.eventos as { id: number }[]).map((e) => e.id));
      cursor = res.body.data.siguienteCursor as string | null;
    } while (cursor && paginas.length < 50);
    return paginas;
  }

  it('por fechaInicio: recorre todo sin repetir ni saltar, desempatando por id', async () => {
    const esperado = [...filas]
      .sort((a, b) => a.fechaInicio.getTime() - b.fechaInicio.getTime() || a.id - b.id)
      .map((f) => f.id);

    const paginas = await recorrer('fechaInicio', 5);
    expect(paginas.map((p) => p.length)).toEqual([5, 5, 5, 5, 3]);
    expect(paginas.flat()).toEqual(esperado);
  });

  it('por inscripcionCierra: los que no tienen cierre van al final', async () => {
    const clave = (f: Fila): number => f.inscripcionCierra?.getTime() ?? Number.POSITIVE_INFINITY;
    const esperado = [...filas].sort((a, b) => clave(a) - clave(b) || a.id - b.id).map((f) => f.id);

    const paginas = await recorrer('inscripcionCierra', 4);
    expect(paginas.flat()).toEqual(esperado);
    expect(new Set(paginas.flat()).size).toBe(filas.length);
  });

  it('un evento insertado entre paginas no hace repetir elementos', async () => {
    const primera = await pedir('get', '/api/eventos?limite=10');
    const vistos: number[] = (primera.body.data.eventos as { id: number }[]).map((e) => e.id);
    // Nuevo evento que cae ANTES del cursor: no debe aparecer ni desplazar nada.
    const nuevoId = await insertar({
      titulo: 'Nuevo',
      fechaInicio: new Date(`${PROXIMO}-01-01T13:00:00Z`),
      fechaFin: new Date(`${PROXIMO}-01-02T13:00:00Z`),
    });
    const segunda = await pedir(
      'get',
      `/api/eventos?limite=100&cursor=${primera.body.data.siguienteCursor as string}`,
    );
    const resto = (segunda.body.data.eventos as { id: number }[]).map((e) => e.id);

    expect(resto.filter((id) => vistos.includes(id))).toEqual([]);
    expect(resto).not.toContain(nuevoId);
    expect(vistos.length + resto.length).toBe(filas.length);
    expect(segunda.body.data.siguienteCursor).toBeNull();
    await prisma.evento.delete({ where: { id: nuevoId } });
  });

  it('rechaza un cursor alterado o de otro orden', async () => {
    const res = await pedir('get', '/api/eventos?limite=5');
    const cursor = res.body.data.siguienteCursor as string;

    expect((await pedir('get', '/api/eventos?cursor=basura')).status).toBe(400);
    const otroOrden = await pedir('get', `/api/eventos?orden=inscripcionCierra&cursor=${cursor}`);
    expect(otroOrden.status).toBe(400);
    expect(otroOrden.body.error.codigo).toBe('CURSOR_INVALIDO');
  });
});

// ===========================================================================
// Creacion, ficha y permisos
// ===========================================================================

describe('crear, ver, editar, verificar y rechazar', () => {
  beforeAll(async () => {
    await limpiarBase();
    await prepararPersonas();
  });

  it('cualquier autenticado crea; nace PENDIENTE salvo PROMOTOR, DOCENTE o DIRECTOR', async () => {
    const estudiante = await crearPorApi('estudiante');
    expect(estudiante.status).toBe(201);
    expect(estudiante.body.data).toMatchObject({ estado: 'PENDIENTE', verificadoPorId: null });

    for (const persona of ['promotor', 'docente', 'director'] as const) {
      const res = await crearPorApi(persona);
      expect(res.body.data, persona).toMatchObject({
        estado: 'VERIFICADO',
        verificadoPorId: personas[persona].id,
        creadoPorId: personas[persona].id,
      });
    }

    expect((await request(app).post('/api/eventos').send(cuerpoBase)).status).toBe(401);
  });

  it('la ficha trae etiquetas, inscritos y equipos', async () => {
    const id = await crearId('promotor', { etiquetas: ['Mineria'] });
    await pedir('post', `/api/eventos/${id}/inscribirse`, 'estudiante');
    await pedir('post', `/api/eventos/${id}/inscribirse`, 'estudiante2');
    await pedir('delete', `/api/eventos/${id}/inscribirse`, 'estudiante2'); // no cuenta
    await pedir('post', `/api/eventos/${id}/inscribirse`, 'docente'); // personal: no cuenta
    await prisma.equipo.create({
      data: {
        eventoId: id,
        nombre: 'Los Andinos',
        liderId: personas.estudiante.id,
        cupo: 4,
        miembros: { create: [{ usuarioId: personas.estudiante.id, rolTecnico: 'backend' }] },
      },
    });

    const ficha = await pedir('get', `/api/eventos/${id}`);
    expect(ficha.status).toBe(200);
    expect(ficha.body.data).toMatchObject({
      id,
      etiquetas: ['mineria'],
      estudiantesInscritos: 1,
      equipos: 1,
      descripcion: 'Descripcion',
    });

    const equipos = await pedir('get', `/api/eventos/${id}/equipos`);
    expect(equipos.body.data).toEqual([
      expect.objectContaining({
        nombre: 'Los Andinos',
        lider: expect.objectContaining({ id: personas.estudiante.id }),
        miembros: [expect.objectContaining({ id: personas.estudiante.id, rolTecnico: 'backend' })],
      }),
    ]);
  });

  it('un evento PENDIENTE solo lo ven su creador y los verificadores', async () => {
    const id = await crearId('estudiante');
    expect((await pedir('get', `/api/eventos/${id}`, 'estudiante')).status).toBe(200);
    expect((await pedir('get', `/api/eventos/${id}`, 'docente')).status).toBe(200);
    expect((await pedir('get', `/api/eventos/${id}`, 'estudiante2')).status).toBe(404);
    expect((await pedir('get', `/api/eventos/${id}`)).status).toBe(404);
    expect((await pedir('get', `/api/eventos/${id}/equipos`)).status).toBe(404);
  });

  describe('verificar y rechazar', () => {
    it('un estudiante que intenta verificar recibe 403', async () => {
      const id = await crearId('estudiante2');
      const res = await pedir('post', `/api/eventos/${id}/verificar`, 'estudiante');
      expect(res.status).toBe(403);
      expect(res.body.error.codigo).toBe('PROHIBIDO');
    });

    it('DOCENTE verifica y queda como verificadoPorId; dos veces da 409', async () => {
      const id = await crearId('estudiante');
      const res = await pedir('post', `/api/eventos/${id}/verificar`, 'docente');
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        estado: 'VERIFICADO',
        verificadoPorId: personas.docente.id,
        verificadoPor: {
          id: personas.docente.id,
          nombres: expect.any(String),
          apellidos: expect.any(String),
        },
      });
      // Y lo ve cualquiera en la ficha: "Verificado por ...".
      const ficha = await request(app).get(`/api/eventos/${id}`);
      expect(ficha.body.data.verificadoPor).toMatchObject({ id: personas.docente.id });

      const otraVez = await pedir('post', `/api/eventos/${id}/verificar`, 'director');
      expect(otraVez.status).toBe(409);
      expect(otraVez.body.error.codigo).toBe('ESTADO_INVALIDO');
    });

    it('rechazar exige motivo y lo guarda', async () => {
      const id = await crearId('estudiante');
      const sinMotivo = await pedir('post', `/api/eventos/${id}/rechazar`, 'director').send({});
      expect(sinMotivo.status).toBe(400);
      const vacio = await pedir('post', `/api/eventos/${id}/rechazar`, 'director').send({
        motivo: '   ',
      });
      expect(vacio.status).toBe(400);

      const res = await pedir('post', `/api/eventos/${id}/rechazar`, 'director').send({
        motivo: 'La convocatoria no es oficial',
      });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        estado: 'RECHAZADO',
        motivoRechazo: 'La convocatoria no es oficial',
      });

      const estudiante = await pedir('post', `/api/eventos/${id}/rechazar`, 'estudiante').send({
        motivo: 'x',
      });
      expect(estudiante.status).toBe(403);
    });

    it('quien publico se entera: aviso al verificar; aviso y correo con el motivo al rechazar', async () => {
      const verificado = await crearId('estudiante');
      await pedir('post', `/api/eventos/${verificado}/verificar`, 'director');
      const rechazado = await crearId('estudiante');
      enviados.length = 0;
      await pedir('post', `/api/eventos/${rechazado}/rechazar`, 'director').send({
        motivo: 'La pagina del organizador no existe',
      });
      const avisos = await prisma.notificacion.findMany({
        where: {
          usuarioId: personas.estudiante.id,
          enlace: { in: [`/eventos/${verificado}`, `/eventos/${rechazado}`] },
        },
        orderBy: { id: 'asc' },
      });
      expect(avisos.map((a) => a.enlace)).toEqual([
        `/eventos/${verificado}`,
        `/eventos/${rechazado}`,
      ]);
      expect(avisos[1]?.cuerpo).toContain('La pagina del organizador no existe');
      expect(enviados).toHaveLength(1);
      expect(enviados[0]?.texto).toContain('La pagina del organizador no existe');
      expect(enviados[0]?.boton.url).toContain(`/eventos/${rechazado}`);
    });

    it('verificar un evento inexistente da 404', async () => {
      expect((await pedir('post', '/api/eventos/999999/verificar', 'director')).status).toBe(404);
    });
  });

  describe('editar', () => {
    it('el creador edita mientras esta PENDIENTE', async () => {
      const id = await crearId('estudiante');
      const res = await pedir('patch', `/api/eventos/${id}`, 'estudiante').send({
        titulo: 'Titulo corregido',
      });
      expect(res.status).toBe(200);
      expect(res.body.data.titulo).toBe('Titulo corregido');
    });

    it('el creador que edita un evento ya verificado recibe 403', async () => {
      const id = await crearId('estudiante');
      await pedir('post', `/api/eventos/${id}/verificar`, 'docente');

      const res = await pedir('patch', `/api/eventos/${id}`, 'estudiante').send({
        titulo: 'Otro titulo',
      });
      expect(res.status).toBe(403);
      expect(res.body.error.codigo).toBe('PROHIBIDO');
    });

    it('otro usuario no edita un evento ajeno, aunque este pendiente', async () => {
      const id = await crearId('estudiante');
      const res = await pedir('patch', `/api/eventos/${id}`, 'estudiante2').send({ titulo: 'x' });
      expect(res.status).toBe(403);
    });

    it('quien verifica corrige un evento pendiente antes de verificarlo, no despues', async () => {
      const id = await crearId('estudiante');
      const res = await pedir('patch', `/api/eventos/${id}`, 'docente').send({
        titulo: 'Hackaton corregido por el docente',
      });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ estado: 'PENDIENTE' });
      await pedir('post', `/api/eventos/${id}/verificar`, 'docente');
      const despues = await pedir('patch', `/api/eventos/${id}`, 'docente').send({ titulo: 'x' });
      expect(despues.status).toBe(403);
    });

    it('DIRECTOR edita siempre', async () => {
      const id = await crearId('promotor'); // nace verificado
      const res = await pedir('patch', `/api/eventos/${id}`, 'director').send({ premio: 'S/ 500' });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ premio: 'S/ 500', estado: 'VERIFICADO' });
    });

    it('marca editadoAManoEn para que el agregador no lo vuelva a tocar', async () => {
      const id = await crearId('estudiante');
      expect((await prisma.evento.findUniqueOrThrow({ where: { id } })).editadoAManoEn).toBeNull();
      await pedir('patch', `/api/eventos/${id}`, 'estudiante').send({ titulo: 'Corregido' });
      expect(
        (await prisma.evento.findUniqueOrThrow({ where: { id } })).editadoAManoEn,
      ).not.toBeNull();
    });

    it('un PATCH vacio da 400', async () => {
      const id = await crearId('estudiante');
      expect((await pedir('patch', `/api/eventos/${id}`, 'estudiante').send({})).status).toBe(400);
    });
  });
});

// ===========================================================================
// Reglas de negocio
// ===========================================================================

describe('reglas de negocio', () => {
  beforeAll(async () => {
    await limpiarBase();
    await prepararPersonas();
  });

  describe('1. solo se inscribe a eventos VERIFICADOS', () => {
    it('falla en un evento PENDIENTE', async () => {
      const id = await crearId('estudiante');
      const res = await pedir('post', `/api/eventos/${id}/inscribirse`, 'estudiante');
      expect(res.status).toBe(409);
      expect(res.body.error.codigo).toBe('EVENTO_NO_VERIFICADO');
    });

    it('funciona en uno VERIFICADO', async () => {
      const id = await crearId('promotor');
      const res = await pedir('post', `/api/eventos/${id}/inscribirse`, 'estudiante');
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({ eventoId: id, estado: 'PENDIENTE' });
    });
  });

  describe('2. no se inscribe si inscripcionCierra ya paso', () => {
    it('falla con el cierre en el pasado', async () => {
      const id = await insertar({ inscripcionCierra: new Date(Date.now() - 60_000) });
      const res = await pedir('post', `/api/eventos/${id}/inscribirse`, 'estudiante');
      expect(res.status).toBe(409);
      expect(res.body.error.codigo).toBe('INSCRIPCION_CERRADA');
    });

    it('sin fecha de cierre, falla si el evento ya empezo aunque no haya terminado', async () => {
      const id = await insertar({
        inscripcionCierra: null,
        fechaInicio: new Date(Date.now() - 3_600_000),
        fechaFin: new Date(Date.now() + 86_400_000),
      });
      const res = await pedir('post', `/api/eventos/${id}/inscribirse`, 'estudiante');
      expect(res.status).toBe(409);
      expect(res.body.error.codigo).toBe('INSCRIPCION_CERRADA');
    });

    it('sin fecha de cierre, funciona antes de que empiece', async () => {
      const id = await insertar({
        inscripcionCierra: null,
        fechaInicio: new Date(Date.now() + 3_600_000),
        fechaFin: new Date(Date.now() + 86_400_000),
      });
      expect((await pedir('post', `/api/eventos/${id}/inscribirse`, 'estudiante')).status).toBe(
        201,
      );
    });

    it('funciona con el cierre en el futuro', async () => {
      const id = await insertar({ inscripcionCierra: new Date(Date.now() + 60_000) });
      expect((await pedir('post', `/api/eventos/${id}/inscribirse`, 'estudiante')).status).toBe(
        201,
      );
    });
  });

  describe('3. un usuario no se inscribe dos veces', () => {
    it('la segunda inscripcion falla', async () => {
      const id = await crearId('promotor');
      expect((await pedir('post', `/api/eventos/${id}/inscribirse`, 'estudiante')).status).toBe(
        201,
      );
      const otra = await pedir('post', `/api/eventos/${id}/inscribirse`, 'estudiante');
      expect(otra.status).toBe(409);
      expect(otra.body.error.codigo).toBe('YA_INSCRITO');
    });

    it('dos peticiones simultaneas dejan una sola inscripcion', async () => {
      const id = await crearId('promotor');
      const respuestas = await Promise.all([
        pedir('post', `/api/eventos/${id}/inscribirse`, 'estudiante2'),
        pedir('post', `/api/eventos/${id}/inscribirse`, 'estudiante2'),
      ]);
      expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(await prisma.inscripcion.count({ where: { eventoId: id } })).toBe(1);
    });

    it('cancelar deja CANCELADA y permite volver a inscribirse', async () => {
      const id = await crearId('promotor');
      await pedir('post', `/api/eventos/${id}/inscribirse`, 'estudiante');
      const baja = await pedir('delete', `/api/eventos/${id}/inscribirse`, 'estudiante');
      expect(baja.status).toBe(200);
      expect(baja.body.data.estado).toBe('CANCELADA');
      expect((await pedir('delete', `/api/eventos/${id}/inscribirse`, 'estudiante')).status).toBe(
        404,
      );

      expect((await pedir('post', `/api/eventos/${id}/inscribirse`, 'estudiante')).status).toBe(
        201,
      );
      expect(await prisma.inscripcion.count({ where: { eventoId: id } })).toBe(1);
    });
  });

  describe('4. fechas: fechaFin >= fechaInicio e inscripcionCierra <= fechaInicio', () => {
    it('falla si fechaFin es anterior a fechaInicio', async () => {
      const res = await crearPorApi('promotor', { fechaFin: `${PROXIMO}-03-09T00:00:00Z` });
      expect(res.status).toBe(400);
      expect(res.body.error.detalles).toEqual([expect.objectContaining({ campo: 'fechaFin' })]);
    });

    it('falla si inscripcionCierra es posterior a fechaInicio', async () => {
      const res = await crearPorApi('promotor', {
        inscripcionCierra: `${PROXIMO}-03-10T13:00:01Z`,
      });
      expect(res.status).toBe(400);
      expect(res.body.error.detalles).toEqual([
        expect.objectContaining({ campo: 'inscripcionCierra' }),
      ]);
    });

    it('en un PATCH parcial se revisa contra lo ya guardado', async () => {
      const id = await crearId('estudiante');
      const res = await pedir('patch', `/api/eventos/${id}`, 'estudiante').send({
        fechaFin: `${PROXIMO}-03-01T00:00:00Z`, // anterior al fechaInicio guardado
      });
      expect(res.status).toBe(400);
      expect(res.body.error.codigo).toBe('VALIDACION');
    });

    it('fechaFin igual a fechaInicio y cierre igual al inicio son validos', async () => {
      const res = await crearPorApi('promotor', {
        fechaFin: cuerpoBase.fechaInicio,
        inscripcionCierra: cuerpoBase.fechaInicio,
      });
      expect(res.status).toBe(201);
    });
  });

  describe('5. etiquetas: se crean si no existen, en minuscula y sin tildes', () => {
    it('normaliza, deduplica y reutiliza las existentes', async () => {
      const res = await crearPorApi('promotor', {
        etiquetas: ['Inteligencia Artificial', '  INTELIGENCIA   artificial ', 'Minería'],
      });
      expect(res.status).toBe(201);
      expect(res.body.data.etiquetas).toEqual(['inteligencia artificial', 'mineria']);

      const otro = await crearPorApi('promotor', { etiquetas: ['MINERIA', 'Ñandú'] });
      expect(otro.body.data.etiquetas).toEqual(['mineria', 'nandu']);
      const nombres = (await prisma.etiqueta.findMany({ orderBy: { nombre: 'asc' } })).map(
        (e) => e.nombre,
      );
      expect(nombres).toEqual(['inteligencia artificial', 'mineria', 'nandu']);
    });

    it('falla con una etiqueta vacia o con mas de 10', async () => {
      expect((await crearPorApi('promotor', { etiquetas: ['   '] })).status).toBe(400);
      const muchas = Array.from({ length: 11 }, (_, i) => `tema ${i}`);
      expect((await crearPorApi('promotor', { etiquetas: muchas })).status).toBe(400);
    });

    it('el PATCH reemplaza las etiquetas', async () => {
      const id = await crearId('estudiante', { etiquetas: ['uno', 'dos'] });
      const res = await pedir('patch', `/api/eventos/${id}`, 'estudiante').send({
        etiquetas: ['Tres'],
      });
      expect(res.body.data.etiquetas).toEqual(['tres']);
    });
  });

  describe('6. si DIRECTOR cambia fecha o sede de un VERIFICADO: auditoria y aviso', () => {
    it('sigue VERIFICADO, deja la fila en auditoria y encola un aviso por inscrito', async () => {
      const id = await crearId('promotor');
      await pedir('post', `/api/eventos/${id}/inscribirse`, 'estudiante');
      await pedir('post', `/api/eventos/${id}/inscribirse`, 'estudiante2');
      await pedir('delete', `/api/eventos/${id}/inscribirse`, 'estudiante2'); // cancelado

      const res = await pedir('patch', `/api/eventos/${id}`, 'director').send({
        fechaInicio: `${PROXIMO}-03-10T15:00:00Z`,
        sede: 'Auditorio', // mismo valor: no cuenta como cambio
      });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        estado: 'VERIFICADO',
        verificadoPorId: personas.promotor.id,
      });

      const registro = await prisma.auditoria.findFirst({
        where: { entidad: 'eventos', entidadId: String(id), accion: 'EVENTO_CAMBIO_LOGISTICA' },
      });
      expect(registro).toMatchObject({
        usuarioId: personas.director.id,
        antes: { fechaInicio: `${PROXIMO}-03-10T13:00:00.000Z` },
        despues: {
          fechaInicio: `${PROXIMO}-03-10T15:00:00.000Z`,
          camposModificados: ['fechaInicio'],
          inscritosAvisados: 1,
        },
      });

      const avisos = await prisma.notificacion.findMany({ where: { enlace: `/eventos/${id}` } });
      expect(avisos).toHaveLength(1);
      expect(avisos[0]).toMatchObject({
        usuarioId: personas.estudiante.id,
        canal: 'APP',
        enviadaEn: null, // en cola
        titulo: 'Cambio en "Hackaton de prueba"',
      });
      expect(avisos[0]?.cuerpo).toMatch(new RegExp(`Inicio: .*${PROXIMO}.* -> .*${PROXIMO}`));
    });

    it('cambiar la sede tambien avisa', async () => {
      const id = await crearId('promotor');
      await pedir('post', `/api/eventos/${id}/inscribirse`, 'estudiante');
      await pedir('patch', `/api/eventos/${id}`, 'director').send({ sede: 'Coliseo' });

      const aviso = await prisma.notificacion.findFirstOrThrow({
        where: { enlace: `/eventos/${id}` },
      });
      expect(aviso.cuerpo).toContain('Sede: Auditorio -> Coliseo');
    });

    it('cambiar otro campo no deja registro ni avisos', async () => {
      const id = await crearId('promotor');
      await pedir('post', `/api/eventos/${id}/inscribirse`, 'estudiante');
      const res = await pedir('patch', `/api/eventos/${id}`, 'director').send({
        titulo: 'Nuevo titulo',
        sede: 'Auditorio',
      });
      expect(res.body.data.estado).toBe('VERIFICADO');
      expect(
        await prisma.auditoria.count({
          where: { entidadId: String(id), accion: 'EVENTO_CAMBIO_LOGISTICA' },
        }),
      ).toBe(0);
      expect(await prisma.notificacion.count({ where: { enlace: `/eventos/${id}` } })).toBe(0);
    });

    it('en un evento PENDIENTE no hay aviso (aun no tiene inscritos)', async () => {
      const id = await crearId('estudiante');
      await pedir('patch', `/api/eventos/${id}`, 'estudiante').send({ sede: 'Otra' });
      expect(
        await prisma.auditoria.count({
          where: { entidadId: String(id), accion: 'EVENTO_CAMBIO_LOGISTICA' },
        }),
      ).toBe(0);
    });
  });
});

// ===========================================================================
// Portadas, calendario, vista previa al compartir e inscripcion abierta
// ===========================================================================

/** Una imagen WebP minima de verdad (1x1): RIFF....WEBPVP8L. */
const WEBP = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64');
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

const subir = (persona: Persona, bytes: Buffer, tipo = 'image/webp') =>
  request(app)
    .post('/api/eventos/portadas')
    .set('Authorization', tokens[persona])
    .set('Content-Type', tipo)
    .send(bytes);

describe('portadas, calendario y vista previa', () => {
  beforeAll(async () => {
    await limpiarBase();
    await prepararPersonas();
  });

  it('sube una portada, crea el evento con ella y la sirve por su URL con uuid', async () => {
    const subida = await subir('promotor', WEBP);
    expect(subida.status).toBe(201);
    const clave = subida.body.data.clave as string;
    expect(clave).toMatch(new RegExp(`^portadas/${personas.promotor.id}/[0-9a-f-]{36}\\.webp$`));

    const res = await crearPorApi('promotor', { portadaClave: clave, requisitos: 'Laptop' });
    expect(res.status).toBe(201);
    const archivo = clave.split('/').at(-1);
    expect(res.body.data).toMatchObject({
      portada: { url: `/api/eventos/${res.body.data.id}/portada/${archivo}`, forma: 'ancha' },
      requisitos: 'Laptop',
    });

    const imagen = await request(app).get(res.body.data.portada.url as string);
    expect(imagen.status).toBe(200);
    expect(imagen.headers['content-type']).toBe('image/webp');
    expect(imagen.headers['cache-control']).toContain('immutable');
    expect(Buffer.compare(imagen.body as Buffer, WEBP)).toBe(0);
    // Por id y otro nombre, no: la URL no se adivina.
    const otro = `/api/eventos/${res.body.data.id}/portada/00000000-0000-0000-0000-000000000000.webp`;
    expect((await request(app).get(otro)).status).toBe(404);
  });

  it('la portada se reconoce por sus bytes y tiene tope de tamano', async () => {
    // Dice ser PNG pero es WebP: vale lo que dicen los bytes.
    const cambiada = await subir('estudiante', WEBP, 'image/png');
    expect(cambiada.status).toBe(201);
    expect(cambiada.body.data.clave).toMatch(/\.webp$/);
    expect((await subir('estudiante', PNG, 'image/png')).body.data.clave).toMatch(/\.png$/);

    const texto = await subir(
      'estudiante',
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
    );
    expect(texto.status).toBe(415);
    expect(texto.body.error.codigo).toBe('TIPO_NO_ADMITIDO');
    const grande = await subir('estudiante', Buffer.concat([WEBP, Buffer.alloc(2 * 1024 * 1024)]));
    expect(grande.status).toBe(413);
    expect((await request(app).post('/api/eventos/portadas').send(WEBP)).status).toBe(401);
  });

  it('no se puede usar la portada de otro ni una que no existe', async () => {
    const ajena = (await subir('docente', WEBP)).body.data.clave as string;
    const res = await crearPorApi('estudiante', { portadaClave: ajena });
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('PORTADA_INVALIDA');
    const inventada = `portadas/${personas.estudiante.id}/11111111-1111-1111-1111-111111111111.webp`;
    expect((await crearPorApi('estudiante', { portadaClave: inventada })).status).toBe(400);
    expect((await crearPorApi('estudiante', { portadaClave: '../otro.webp' })).status).toBe(400);
  });

  it('un evento importado muestra la imagen de un dominio admitido como logo; otra, ninguna', async () => {
    const admitida = `https://${DOMINIOS_IMAGEN_EXTERNA[0]}/photos/a/medium_square.png`;
    const conLogo = await insertar({ titulo: 'Con logo', aficheUrl: admitida });
    const ajena = await insertar({
      titulo: 'Ajena',
      aficheUrl: 'https://cualquiera.example/x.png',
    });
    expect((await pedir('get', `/api/eventos/${conLogo}`)).body.data.portada).toEqual({
      url: admitida,
      forma: 'logo',
    });
    expect((await pedir('get', `/api/eventos/${ajena}`)).body.data.portada).toBeNull();
  });

  it('cada dominio de imagenes admitido esta en la CSP de nginx', () => {
    const entrypoint = readFileSync(
      new URL('../../../../infra/nginx/entrypoint.sh', import.meta.url),
      'utf8',
    );
    const imgSrc = /Content-Security-Policy[^\n]*img-src ([^;]+);/.exec(entrypoint)?.[1] ?? '';
    for (const dominio of DOMINIOS_IMAGEN_EXTERNA) expect(imgSrc).toContain(`https://${dominio}`);
  });

  it('abiertas=true: solo con la inscripcion abierta', async () => {
    const dia = 86_400_000;
    const ahora = Date.now();
    const futuro = (d: number) => new Date(ahora + d * dia);
    await insertar({
      titulo: 'Ventana cierra pronto',
      inscripcionCierra: futuro(2),
      fechaInicio: futuro(5),
      fechaFin: futuro(6),
    });
    await insertar({
      titulo: 'Ventana ya cerro',
      inscripcionCierra: futuro(-1),
      fechaInicio: futuro(5),
      fechaFin: futuro(6),
    });
    await insertar({
      titulo: 'Ventana sin cierre, no empieza',
      fechaInicio: futuro(3),
      fechaFin: futuro(4),
    });
    await insertar({
      titulo: 'Ventana sin cierre, en curso',
      fechaInicio: futuro(-1),
      fechaFin: futuro(2),
    });
    const res = await pedir('get', '/api/eventos?abiertas=true&orden=inscripcionCierra&q=ventana');
    expect((res.body.data.eventos as { titulo: string }[]).map((e) => e.titulo)).toEqual([
      'Ventana cierra pronto',
      'Ventana sin cierre, no empieza',
    ]);
  });

  it('calendario .ics de un evento visible; 404 de uno pendiente sin sesion', async () => {
    const id = await crearId('promotor', { titulo: 'Congreso, de; Sistemas' });
    const res = await request(app)
      .get(`/api/eventos/${id}/calendario.ics`)
      .set('Host', 'convoca.test');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/calendar');
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="congreso-de-sistemas.ics"',
    );
    expect(res.text).toContain('SUMMARY:Congreso\\, de\\; Sistemas');
    expect(res.text).toContain(`DTSTART:${PROXIMO}0310T130000Z`);
    expect(res.text).toContain(`URL:http://convoca.test/eventos/${id}`);
    expect(res.text).toMatch(/\r\n$/);

    const pendiente = await crearId('estudiante');
    expect((await request(app).get(`/api/eventos/${pendiente}/calendario.ics`)).status).toBe(404);
  });

  it('vista previa para los bots: Open Graph con portada y cierre; nada de uno pendiente', async () => {
    const clave = (await subir('promotor', WEBP)).body.data.clave as string;
    const id = await crearId('promotor', { titulo: 'Hackatón <Andina>', portadaClave: clave });
    const res = await request(app)
      .get(`/api/compartir/eventos/${id}`)
      .set('Host', 'convoca.test')
      .set('X-Forwarded-Proto', 'https');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('<meta property="og:title" content="Hackatón &lt;Andina&gt;">');
    expect(res.text).toMatch(
      /og:description" content="Inscripciones hasta el [^"]+ · Hackatón · Auditorio, Cerro de Pasco, Peru"/,
    );
    expect(res.text).toContain(`content="https://convoca.test/api/eventos/${id}/portada/`);
    expect(res.text).toContain('<meta property="og:image:width" content="1200">');
    expect(res.text).toContain(
      `<meta property="og:url" content="https://convoca.test/eventos/${id}">`,
    );

    const sinPortada = await crearId('promotor');
    expect(
      (await request(app).get(`/api/compartir/eventos/${sinPortada}`).set('Host', 'c.test')).text,
    ).toContain('content="http://c.test/og-convoca.png"');
    const pendiente = await crearId('estudiante', { titulo: 'Secreto' });
    const oculto = await request(app).get(`/api/compartir/eventos/${pendiente}`);
    expect(oculto.status).toBe(404);
    expect(oculto.text).not.toContain('Secreto');
  });
});
