import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LIMITES_PADRON, type FilaPadron, type FilaRevisada } from '@convoca/compartido';
import { desconectarPrisma, prisma } from '../../src/lib/prisma.js';
import { pdfCuadroDeMerito } from '../pdf-merito.js';
import { appDePruebas, crearUsuario, limpiarBase, tokenPara } from './ayudantes.js';

// Padron inventado. El flujo de la pantalla: leer cada archivo -> revisar todas las filas
// juntas (vista previa) -> importar las confirmadas en una sola transaccion.

const app = appDePruebas();
let admin: string;
let director: string;
let docente: string;

const leer = (datos: Buffer, nombre: string, token = admin) =>
  request(app)
    .post('/api/padron/leer')
    .query({ nombre })
    .set('Authorization', token)
    .set('Content-Type', 'application/octet-stream')
    .send(datos);

const revisar = (filas: FilaPadron[]) =>
  request(app).post('/api/padron/revisar').set('Authorization', admin).send({ filas });

const importar = (filas: FilaPadron[]) =>
  request(app).post('/api/padron/importar').set('Authorization', admin).send({ filas });

const fila = (datos: Partial<FilaPadron>): FilaPadron => ({
  origen: '',
  apellidoPaterno: 'Quispe',
  apellidoMaterno: 'Mamani',
  nombres: 'Rosa',
  correo: null,
  anioIngreso: 2023,
  ...datos,
});

beforeAll(async () => {
  await limpiarBase();
  admin = await tokenPara(await crearUsuario(['ADMIN']));
  director = await tokenPara(await crearUsuario(['DIRECTOR']));
  docente = await tokenPara(await crearUsuario(['DOCENTE']));
});
beforeEach(async () => {
  await prisma.padronEstudiante.deleteMany();
});
afterAll(desconectarPrisma);

describe('acceso', () => {
  it('ADMIN lo modifica, DIRECTOR solo lo ve, nadie mas', async () => {
    expect((await request(app).get('/api/padron').set('Authorization', director)).status).toBe(200);
    expect((await request(app).get('/api/padron').set('Authorization', docente)).status).toBe(403);
    expect((await request(app).get('/api/padron')).status).toBe(401);
    const alta = { ...fila({}), correo: null };
    expect(
      (await request(app).post('/api/padron').set('Authorization', director).send(alta)).status,
    ).toBe(403);
    expect((await leer(Buffer.from('x'), 'a.csv', director)).status).toBe(403);
  });
});

describe('importar: leer -> revisar -> importar', () => {
  it('un PDF de e-UNDAC y un CSV juntos, con cada tipo de conflicto en la vista previa', async () => {
    await prisma.padronEstudiante.create({
      data: {
        apellidoPaterno: 'Torres',
        apellidoMaterno: 'Lima',
        nombres: 'Carlos',
        correo: 'ctorresl@undac.edu.pe',
        anioIngreso: 2020,
      },
    });

    const pdf = pdfCuadroDeMerito([
      { codigo: '2304403040', nombre: 'QUISPE MAMANI, Rosa Elena' },
      { codigo: '2304403041', nombre: 'ESPINOZA CUTIPA, Juan' },
      { codigo: '2304403042', nombre: 'ESPINOZA CRISPIN, Jorge' },
      { codigo: '2004403043', nombre: 'TORRES LIMA, Carlos' },
      { codigo: '2104403044', nombre: 'DE LA CRUZ SOTO, Lucia' },
    ]);
    const csv = Buffer.from(
      'Apellido paterno;Apellido materno;Nombres;Correo institucional;Año de ingreso\n' +
        'Torres;Leon;Clara;ctorresl@undac.edu.pe;2022\n' +
        'Paucar;;Ana;ana@gmail.com;2022\n' +
        'Vega;Rios;;;2022\n',
    );

    const lPdf = await leer(pdf, 'Merito-99Z Primer Semestre.pdf');
    const lCsv = await leer(csv, 'extra.csv');
    expect(lPdf.status).toBe(200);
    expect(lCsv.status).toBe(200);
    const filas = [
      ...(lPdf.body as { data: { filas: FilaPadron[] } }).data.filas,
      ...(lCsv.body as { data: { filas: FilaPadron[] } }).data.filas,
    ];

    const rev = await revisar(filas);
    expect(rev.status).toBe(200);
    const { filas: revisadas, cuenta } = (
      rev.body as { data: { filas: FilaRevisada[]; cuenta: Record<string, number> } }
    ).data;
    const clase = (nombres: string) => revisadas.find((r) => r.nombres === nombres)?.clase;
    expect(clase('Rosa Elena')).toBe('NUEVA');
    expect(clase('Lucia')).toBe('NUEVA');
    expect(revisadas.find((r) => r.nombres === 'Lucia')?.apellidoCompuesto).toBe(true);
    expect(clase('Juan')).toBe('CORREO_REPETIDO'); // jespinozac dos veces en el archivo
    expect(clase('Jorge')).toBe('CORREO_REPETIDO');
    expect(clase('Carlos')).toBe('EXISTENTE');
    expect(clase('Clara')).toBe('CORREO_REPETIDO'); // el correo ya es de Carlos en el padron
    expect(clase('Ana')).toBe('OTRO_DOMINIO');
    expect(revisadas.find((r) => r.apellidoPaterno === 'Vega')?.clase).toBe('INCOMPLETA');
    expect(cuenta).toEqual({
      NUEVA: 2,
      EXISTENTE: 1,
      CORREO_REPETIDO: 3,
      OTRO_DOMINIO: 1,
      INCOMPLETA: 1,
    });

    // El admin corrige uno de los repetidos y descarta lo demas que no es nuevo.
    const corregidas = filas
      .map((f) => (f.nombres === 'Jorge' ? { ...f, correo: 'jespinozac2@undac.edu.pe' } : f))
      .filter((f) => ['Rosa Elena', 'Lucia', 'Jorge'].includes(f.nombres));
    const imp = await importar(corregidas);
    expect(imp.status).toBe(201);
    expect(imp.body).toEqual({ data: { importados: 3 } });

    const guardados = await prisma.padronEstudiante.findMany({
      orderBy: { correo: 'asc' },
      select: { correo: true, apellidoPaterno: true, anioIngreso: true, estado: true },
    });
    expect(guardados).toEqual([
      {
        correo: 'ctorresl@undac.edu.pe',
        apellidoPaterno: 'Torres',
        anioIngreso: 2020,
        estado: 'PENDIENTE',
      },
      {
        correo: 'jespinozac2@undac.edu.pe',
        apellidoPaterno: 'Espinoza',
        anioIngreso: 2023,
        estado: 'PENDIENTE',
      },
      {
        correo: 'ldelacruzs@undac.edu.pe',
        apellidoPaterno: 'De la Cruz',
        anioIngreso: 2021,
        estado: 'PENDIENTE',
      },
      {
        correo: 'rquispem@undac.edu.pe',
        apellidoPaterno: 'Quispe',
        anioIngreso: 2023,
        estado: 'PENDIENTE',
      },
    ]);
  });

  it('todo o nada: si una fila ya no es nueva, no se guarda ninguna', async () => {
    await prisma.padronEstudiante.create({
      data: {
        apellidoPaterno: 'Vega',
        apellidoMaterno: 'Rios',
        nombres: 'Pedro',
        correo: 'pvegar@undac.edu.pe',
        anioIngreso: 2022,
      },
    });
    const res = await importar([
      fila({ origen: 'a.csv · fila 2' }),
      fila({
        origen: 'a.csv · fila 3',
        apellidoPaterno: 'Vega',
        apellidoMaterno: 'Rios',
        nombres: 'Pablo',
      }),
    ]);
    expect(res.status).toBe(409);
    const cuerpo = res.body as { error: { codigo: string; detalles: { origen: string }[] } };
    expect(cuerpo.error.codigo).toBe('PADRON_CON_CONFLICTOS');
    expect(cuerpo.error.detalles).toEqual([
      expect.objectContaining({ origen: 'a.csv · fila 3', clase: 'CORREO_REPETIDO' }),
    ]);
    expect(await prisma.padronEstudiante.count()).toBe(1);
  });

  it('rechaza archivos que no corresponden, enormes o demasiadas filas', async () => {
    const otro = await leer(
      pdfCuadroDeMerito([{ codigo: '2304403040', nombre: 'QUISPE MAMANI, Rosa' }], {
        titulo: 'RECORD ACADEMICO',
      }),
      'record.pdf',
    );
    expect(otro.status).toBe(422);
    expect((otro.body as { error: { codigo: string } }).error.codigo).toBe('ARCHIVO_INVALIDO');

    const enorme = await leer(Buffer.alloc(LIMITES_PADRON.bytes + 1, 0x41), 'enorme.csv');
    expect(enorme.status).toBe(413);
    expect((enorme.body as { error: { codigo: string } }).error.codigo).toBe(
      'ARCHIVO_DEMASIADO_GRANDE',
    );

    const muchas = Array.from({ length: LIMITES_PADRON.filasPorImportacion + 1 }, () => fila({}));
    expect((await revisar(muchas)).status).toBe(400);
    expect(await prisma.padronEstudiante.count()).toBe(0);
  });

  it('descarga la plantilla vacia', async () => {
    const res = await request(app)
      .get('/api/padron/plantilla')
      .set('Authorization', admin)
      .buffer(true)
      .parse((r, listo) => {
        const partes: Buffer[] = [];
        r.on('data', (p: Buffer) => partes.push(p));
        r.on('end', () => {
          listo(null, Buffer.concat(partes));
        });
      });
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toContain('plantilla-padron.xlsx');
    expect((res.body as Buffer).subarray(0, 2).toString()).toBe('PK');
  });
});

describe('lista, alta, edicion, quitar y reincorporar', () => {
  it('lista con busqueda, filtros y contadores por año', async () => {
    const ana = await crearUsuario(['ESTUDIANTE'], { email: 'apaucar@undac.edu.pe' });
    await prisma.padronEstudiante.createMany({
      data: [
        {
          apellidoPaterno: 'Quispe',
          apellidoMaterno: 'Mamani',
          nombres: 'Rosa',
          correo: 'rquispem@undac.edu.pe',
          anioIngreso: 2023,
        },
        {
          apellidoPaterno: 'Paucar',
          apellidoMaterno: null,
          nombres: 'Ana',
          correo: 'apaucar@undac.edu.pe',
          anioIngreso: 2023,
          estado: 'REGISTRADO',
          usuarioId: ana.id,
        },
        {
          apellidoPaterno: 'Vega',
          apellidoMaterno: 'Rios',
          nombres: 'Pedro',
          correo: 'pvegar@undac.edu.pe',
          anioIngreso: 2021,
          estado: 'RETIRADO',
        },
      ],
    });
    const lista = async (query: Record<string, string>) =>
      (
        (await request(app).get('/api/padron').query(query).set('Authorization', admin)).body as {
          data: { total: number; estudiantes: { nombres: string }[]; porAnio: unknown[] };
        }
      ).data;

    const todo = await lista({});
    expect(todo.total).toBe(3);
    expect(todo.porAnio).toEqual([
      { anio: 2023, pendientes: 1, registrados: 1, retirados: 0 },
      { anio: 2021, pendientes: 0, registrados: 0, retirados: 1 },
    ]);
    expect((await lista({ anio: '2023' })).total).toBe(2);
    expect((await lista({ estado: 'RETIRADO' })).estudiantes.map((e) => e.nombres)).toEqual([
      'Pedro',
    ]);
    expect((await lista({ q: 'quispe rosa' })).total).toBe(1);
    expect((await lista({ q: 'apaucar@' })).total).toBe(1);
  });

  it('agrega a mano con el correo de la regla y rechaza duplicados u otro dominio', async () => {
    const alta = (datos: object) =>
      request(app).post('/api/padron').set('Authorization', admin).send(datos);
    const base = {
      apellidoPaterno: 'peña',
      apellidoMaterno: 'ÑAUPARI',
      nombres: 'iñigo',
      correo: null,
      anioIngreso: 2024,
    };
    const res = await alta(base);
    expect(res.status).toBe(201);
    expect((res.body as { data: object }).data).toMatchObject({
      apellidoPaterno: 'Peña',
      apellidoMaterno: 'Ñaupari',
      nombres: 'Iñigo',
      correo: 'ipenan@undac.edu.pe',
      estado: 'PENDIENTE',
    });
    expect((await alta(base)).status).toBe(409);
    expect((await alta({ ...base, correo: 'inigo@gmail.com' })).status).toBe(400);
    expect((await alta({ ...base, nombres: 'Otro', anioIngreso: 2099 })).status).toBe(400);
  });

  it('editar a quien ya tiene cuenta cambia tambien su nombre y su correo de acceso', async () => {
    const cuenta = await crearUsuario(['ESTUDIANTE'], { email: 'rquispem@undac.edu.pe' });
    const { id } = await prisma.padronEstudiante.create({
      data: {
        apellidoPaterno: 'Quispe',
        apellidoMaterno: 'Mamani',
        nombres: 'Rosa',
        correo: 'rquispem@undac.edu.pe',
        anioIngreso: 2023,
        estado: 'REGISTRADO',
        usuarioId: cuenta.id,
      },
    });
    const res = await request(app).patch(`/api/padron/${id}`).set('Authorization', admin).send({
      apellidoPaterno: 'Quispe',
      apellidoMaterno: 'Mamani',
      nombres: 'Rosa Elena',
      correo: 'rquispem2@undac.edu.pe',
      anioIngreso: 2023,
    });
    expect(res.status).toBe(200);
    expect(
      await prisma.usuario.findUniqueOrThrow({
        where: { id: cuenta.id },
        select: { email: true, nombres: true, apellidos: true },
      }),
    ).toEqual({
      email: 'rquispem2@undac.edu.pe',
      nombres: 'Rosa Elena',
      apellidos: 'Quispe Mamani',
    });
    expect(
      (
        await request(app).patch('/api/padron/999999').set('Authorization', admin).send({
          apellidoPaterno: 'X',
          apellidoMaterno: null,
          nombres: 'Y',
          correo: null,
          anioIngreso: 2023,
        })
      ).status,
    ).toBe(404);
  });

  it('quitar: sin cuenta se borra; con cuenta pasa a RETIRADO y se desactiva; reincorporar la reactiva', async () => {
    const cuenta = await crearUsuario(['ESTUDIANTE'], { email: 'bpaucar@undac.edu.pe' });
    const sin = await prisma.padronEstudiante.create({
      data: {
        apellidoPaterno: 'Vega',
        apellidoMaterno: 'Rios',
        nombres: 'Pedro',
        correo: 'pvegar@undac.edu.pe',
        anioIngreso: 2021,
      },
    });
    const con = await prisma.padronEstudiante.create({
      data: {
        apellidoPaterno: 'Paucar',
        apellidoMaterno: null,
        nombres: 'Berta',
        correo: 'bpaucar@undac.edu.pe',
        anioIngreso: 2023,
        estado: 'REGISTRADO',
        usuarioId: cuenta.id,
      },
    });
    const res = await request(app)
      .post('/api/padron/quitar')
      .set('Authorization', admin)
      .send({ ids: [sin.id, con.id] });
    expect(res.body).toEqual({ data: { borrados: 1, retirados: 1 } });
    expect(await prisma.padronEstudiante.findUnique({ where: { id: sin.id } })).toBeNull();
    expect(
      (await prisma.padronEstudiante.findUniqueOrThrow({ where: { id: con.id } })).estado,
    ).toBe('RETIRADO');
    expect((await prisma.usuario.findUniqueOrThrow({ where: { id: cuenta.id } })).activo).toBe(
      false,
    );

    const re = await request(app)
      .post(`/api/padron/${con.id}/reincorporar`)
      .set('Authorization', admin);
    expect((re.body as { data: { estado: string } }).data.estado).toBe('REGISTRADO');
    expect((await prisma.usuario.findUniqueOrThrow({ where: { id: cuenta.id } })).activo).toBe(
      true,
    );
    // Reincorporar a quien no esta retirado: 409.
    expect(
      (await request(app).post(`/api/padron/${con.id}/reincorporar`).set('Authorization', admin))
        .status,
    ).toBe(409);
  });
});
