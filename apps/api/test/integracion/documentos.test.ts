import type {
  DetalleSolicitud,
  FichaEvento,
  PaginaEventos,
  PaginaSolicitudes,
  PersonaBuscada,
} from '@convoca/compartido';
import request from 'supertest';
import { Readable } from 'node:stream';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { desconectarSemilla, sembrarTramites } from '../../prisma/seed.js';
import { instanteLima } from '../../src/dominio/tiempo-lima.js';
import { desconectarPrisma, prisma } from '../../src/lib/prisma.js';
import { appDePruebas, crearUsuario, limpiarBase, tokenPara } from './ayudantes.js';

/** Adjuntos, busqueda de personas y los campos que agrego la web (inscrito, pasoRol, fuente). */

// MinIO en memoria: los tests de integracion no dependen del almacen de objetos.
const almacen = vi.hoisted(() => new Map<string, Buffer>());
vi.mock('../../src/lib/clientes.js', () => ({
  obtenerMinio: () => ({
    putObject: (_bucket: string, clave: string, contenido: Buffer) => {
      almacen.set(clave, contenido);
      return Promise.resolve({ etag: 'x' });
    },
    getObject: (_bucket: string, clave: string) => {
      const contenido = almacen.get(clave);
      return contenido
        ? Promise.resolve(Readable.from([contenido]))
        : Promise.reject(new Error(`no existe ${clave}`));
    },
  }),
  cerrarClientes: () => Promise.resolve(),
}));

const app = appDePruebas();
type Persona = 'estudiante' | 'ajeno' | 'tutor' | 'director';
const personas = {} as Record<Persona, { id: number }>;
const tokens = {} as Record<Persona, string>;
let eventoId = 0;
let solicitudId = 0;

const pedir = (metodo: 'get' | 'post' | 'patch', ruta: string, persona: Persona) =>
  request(app)[metodo](ruta).set('Authorization', tokens[persona]);

const PDF = Buffer.from('%PDF-1.4\n% prueba\n%%EOF\n');
const subir = (id: number, persona: Persona, campo: string, tipo = 'application/pdf') =>
  pedir('post', `/api/solicitudes/${id}/adjuntos?campo=${campo}&nombre=constancia.pdf`, persona)
    .set('Content-Type', tipo)
    .send(PDF);

beforeAll(async () => {
  await limpiarBase();
  await sembrarTramites();
  const roles = {
    estudiante: 'ESTUDIANTE',
    ajeno: 'ESTUDIANTE',
    tutor: 'TUTOR',
    director: 'DIRECTOR',
  } as const;
  for (const [nombre, rol] of Object.entries(roles) as [Persona, (typeof roles)[Persona]][]) {
    personas[nombre] = await crearUsuario([rol]);
    tokens[nombre] = await tokenPara(personas[nombre]);
  }
  await prisma.usuario.update({
    where: { id: personas.ajeno.id },
    data: { nombres: 'Lucia', apellidos: 'Mendoza Rojas', codigoAlumno: '2021100555' },
  });

  const fuente = await prisma.fuenteExterna.create({
    data: { codigo: 'devpost', nombre: 'Devpost', tipo: 'API', url: 'https://example.org' },
  });
  const comun = {
    tipo: 'HACKATON' as const,
    descripcion: '-',
    organizador: '-',
    modalidad: 'PRESENCIAL' as const,
    fechaInicio: instanteLima('2026-12-14', '09:00'),
    fechaFin: instanteLima('2026-12-15', '18:00'),
    estado: 'VERIFICADO' as const,
  };
  eventoId = (await prisma.evento.create({ data: { ...comun, titulo: 'Hackaton local' } })).id;
  await prisma.evento.create({
    data: { ...comun, titulo: 'Hackaton importada', fuenteId: fuente.id, fuenteExternaRef: 'x' },
  });

  const res = await pedir('post', '/api/solicitudes', 'estudiante').send({
    tipo: 'HACKATON',
    eventoId,
    docenteResponsableId: personas.tutor.id,
    fechaSalida: '2026-12-14',
    fechaRetorno: '2026-12-15',
    datos: { nombreEquipo: 'Los Andinos', requiereJustificacion: 'SI' },
  });
  solicitudId = (res.body.data as DetalleSolicitud).id;
});

afterAll(async () => {
  await desconectarPrisma();
  await desconectarSemilla();
});

describe('adjuntos', () => {
  it('sube el archivo, lo pone en datos[campo] y lo muestra con su nombre', async () => {
    const res = await subir(solicitudId, 'estudiante', 'constanciaInscripcion');
    expect(res.status).toBe(201);
    const detalle = res.body.data as DetalleSolicitud;
    const documento = detalle.documentos.at(-1);
    expect(documento).toMatchObject({ tipo: 'ADJUNTO', nombreArchivo: 'constancia.pdf' });
    expect(detalle.datos.constanciaInscripcion).toBe(documento?.id);
    // El resto del borrador sigue ahi.
    expect(detalle.datos.nombreEquipo).toBe('Los Andinos');
    expect([...almacen.keys()]).toEqual([expect.stringMatching(/^adjuntos\/HACKATON-.+\.pdf$/)]);
  });

  it('la descargan quienes ven la solicitud; el resto recibe 404', async () => {
    const detalle = (await pedir('get', `/api/solicitudes/${solicitudId}`, 'estudiante')).body
      .data as DetalleSolicitud;
    const documentoId = detalle.documentos.at(-1)?.id;
    const ruta = `/api/solicitudes/${solicitudId}/adjuntos/${documentoId}`;

    const propia = await pedir('get', ruta, 'estudiante').buffer(true);
    expect(propia.status).toBe(200);
    expect(propia.headers['content-type']).toBe('application/pdf');
    expect(propia.headers['content-disposition']).toContain('constancia.pdf');
    expect(Buffer.from(propia.body as Buffer).equals(PDF)).toBe(true);

    expect((await pedir('get', ruta, 'ajeno')).status).toBe(404);
  });

  it('rechaza un campo que no es archivo (400), otro tipo (415) y a quien no es dueno', async () => {
    expect((await subir(solicitudId, 'estudiante', 'nombreEquipo')).status).toBe(400);
    const tipo = await subir(solicitudId, 'estudiante', 'constanciaInscripcion', 'text/plain');
    expect(tipo.status).toBe(415);
    expect(tipo.body.error.codigo).toBe('TIPO_NO_ADMITIDO');
    expect((await subir(solicitudId, 'ajeno', 'constanciaInscripcion')).status).toBe(404);
    expect((await subir(solicitudId, 'director', 'constanciaInscripcion')).status).toBe(403);
  });
});

describe('GET /api/usuarios', () => {
  it('lista los docentes responsables posibles, sin correo', async () => {
    const res = await pedir('get', '/api/usuarios?rol=DOCENTE', 'estudiante');
    expect(res.status).toBe(200);
    const docentes = res.body.data as PersonaBuscada[];
    expect(docentes.map((d) => d.id)).toEqual([personas.tutor.id]);
    expect(docentes[0]).not.toHaveProperty('email');
  });

  it('busca estudiantes por nombre o codigo, y exige al menos 2 letras', async () => {
    const porNombre = await pedir('get', '/api/usuarios?rol=ESTUDIANTE&q=lucia mend', 'estudiante');
    expect((porNombre.body.data as PersonaBuscada[]).map((p) => p.id)).toEqual([personas.ajeno.id]);
    const porCodigo = await pedir('get', '/api/usuarios?rol=ESTUDIANTE&q=2021100', 'estudiante');
    expect((porCodigo.body.data as PersonaBuscada[])[0]?.codigoAlumno).toBe('2021100555');
    expect((await pedir('get', '/api/usuarios?rol=ESTUDIANTE', 'estudiante')).status).toBe(400);
    expect((await request(app).get('/api/usuarios?rol=DOCENTE')).status).toBe(401);
  });
});

describe('datos para la web', () => {
  it('la ficha dice si estoy inscrito', async () => {
    const ficha = async () =>
      (await pedir('get', `/api/eventos/${eventoId}`, 'estudiante')).body.data as FichaEvento;
    expect((await ficha()).inscrito).toBe(false);
    expect((await pedir('post', `/api/eventos/${eventoId}/inscribirse`, 'estudiante')).status).toBe(
      201,
    );
    expect((await ficha()).inscrito).toBe(true);
  });

  it('el resumen de evento trae su fuente (null si se publico en Convoca)', async () => {
    const res = await request(app).get('/api/eventos');
    const eventos = (res.body.data as PaginaEventos).eventos;
    expect(eventos.find((e) => e.titulo === 'Hackaton importada')?.fuente).toBe('Devpost');
    expect(eventos.find((e) => e.titulo === 'Hackaton local')?.fuente).toBeNull();
  });

  it('mis solicitudes traen el rol del paso actual', async () => {
    const res = await pedir('get', '/api/solicitudes/mias', 'estudiante');
    const [resumen] = (res.body.data as PaginaSolicitudes).solicitudes;
    expect(resumen?.pasoRol).toBeNull(); // BORRADOR
    await prisma.solicitud.update({
      where: { id: solicitudId },
      data: { estado: 'ENVIADA', pasoActual: 1 },
    });
    const enviada = await pedir('get', '/api/solicitudes/mias', 'estudiante');
    expect((enviada.body.data as PaginaSolicitudes).solicitudes[0]?.pasoRol).toBe('TUTOR');
  });
});
