import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { desconectarSemilla, sembrarTramites } from '../../prisma/seed.js';
import type * as ModuloCorreo from '../../src/lib/correo.js';
import type { Correo } from '../../src/lib/correo.js';
import { desconectarPrisma, prisma } from '../../src/lib/prisma.js';
import { activarCorreo, appDePruebas, crearUsuario, limpiarBase, tokenPara } from './ayudantes.js';

/**
 * Participantes que todavia no tienen cuenta: se agregan desde el padron, les llega un correo
 * y, cuando crean su cuenta, la solicitud ya esta en sus tramites.
 */

const buzon = vi.hoisted(() => [] as Correo[]);
const smtp = vi.hoisted(() => ({ caido: false }));
vi.mock('../../src/lib/correo.js', async () => {
  const { AppError } = await import('../../src/lib/app-error.js');
  const real = await vi.importActual<typeof ModuloCorreo>('../../src/lib/correo.js');
  return {
    ...real,
    enviarCorreo: (correo: Correo) => {
      if (smtp.caido) {
        return Promise.reject(new AppError(503, 'CORREO_NO_ENVIADO', 'No salio.'));
      }
      buzon.push(correo);
      return Promise.resolve();
    },
  };
});

const app = appDePruebas();
let docente = { id: 0 };
let estudiante = { id: 0 };

const como = async (
  usuario: { id: number },
  metodo: 'get' | 'post' | 'delete',
  ruta: string,
  cuerpo?: object,
) => {
  const peticion = request(app)
    [metodo](ruta)
    .set('Authorization', await tokenPara(usuario));
  return cuerpo ? peticion.send(cuerpo) : peticion;
};

interface Fila {
  id: number;
  usuarioId: number | null;
  nombres: string;
  apellidos: string;
  rol: string;
}

async function visita(): Promise<number> {
  const res = await como(docente, 'post', '/api/solicitudes', { tipo: 'VISITA_TECNICA' });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return (res.body.data as { id: number }).id;
}

let correlativo = 0;
async function enPadron(datos: { estado?: 'PENDIENTE' | 'RETIRADO'; nombres?: string } = {}) {
  correlativo += 1;
  return prisma.padronEstudiante.create({
    data: {
      apellidoPaterno: 'Huaman',
      apellidoMaterno: 'Rojas',
      nombres: datos.nombres ?? `Lucia ${correlativo}`,
      correo: `lhuaman${correlativo}@undac.edu.pe`,
      anioIngreso: 2024,
      estado: datos.estado ?? 'PENDIENTE',
    },
  });
}

beforeAll(async () => {
  await limpiarBase();
  await activarCorreo();
  await sembrarTramites();
  docente = await crearUsuario(['DOCENTE']);
  estudiante = await crearUsuario(['ESTUDIANTE']);
});
beforeEach(() => {
  buzon.length = 0;
  smtp.caido = false;
});
afterAll(async () => {
  await desconectarSemilla();
  await desconectarPrisma();
});

describe('agregar desde el padron a quien no tiene cuenta', () => {
  it('queda en participantes sin usuario, con el nombre del padron, y le llega el correo', async () => {
    const id = await visita();
    const fila = await enPadron({ nombres: 'Lucia Andrea' });
    const res = await como(docente, 'post', `/api/solicitudes/${id}/participantes`, {
      padronId: fila.id,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const agregada = (res.body.data as Fila[]).find((p) => p.usuarioId === null);
    expect(agregada).toMatchObject({
      nombres: 'Lucia Andrea',
      apellidos: 'Huaman Rojas',
      rol: 'INTEGRANTE',
    });

    expect(buzon).toHaveLength(1);
    expect(buzon[0]?.para).toBe(fila.correo);
    expect(buzon[0]?.texto).toMatch(/Te agregaron al trámite de Visita/);
    expect(buzon[0]?.texto).toContain('crea tu');
    expect(buzon[0]?.texto).toContain('cuenta para seguirlo');
    // El boton lleva a crear la cuenta, con el correo ya puesto.
    expect(buzon[0]?.boton.texto).toBe('Crear mi cuenta');
    expect(buzon[0]?.boton.url).toBe(
      `http://localhost:5173/registro?correo=${encodeURIComponent(buzon[0]?.para ?? '')}`,
    );

    const enBase = await prisma.participante.findFirstOrThrow({
      where: { solicitudId: id, padronId: fila.id },
    });
    expect(enBase.usuarioId).toBeNull();
  });

  it('si el correo no sale, igual queda agregada', async () => {
    const id = await visita();
    const fila = await enPadron();
    smtp.caido = true;
    const res = await como(docente, 'post', `/api/solicitudes/${id}/participantes`, {
      padronId: fila.id,
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toHaveLength(2);
  });

  it('no se repite: ni la misma fila del padron, ni la cuenta que ya salio de esa fila', async () => {
    const id = await visita();
    const fila = await enPadron();
    const agregar = (cuerpo: object) =>
      como(docente, 'post', `/api/solicitudes/${id}/participantes`, cuerpo);
    expect((await agregar({ padronId: fila.id })).status).toBe(201);
    const otra = await agregar({ padronId: fila.id });
    expect(otra.status).toBe(409);
    expect(otra.body.error.codigo).toBe('YA_PARTICIPA');

    // Un estudiante con cuenta que viene del padron: por cuenta o por padron, es el mismo.
    const conCuenta = await enPadron();
    const usuario = await crearUsuario(['ESTUDIANTE']);
    await prisma.padronEstudiante.update({
      where: { id: conCuenta.id },
      data: { estado: 'REGISTRADO', usuarioId: usuario.id },
    });
    expect((await agregar({ usuarioId: usuario.id })).status).toBe(201);
    expect((await agregar({ padronId: conCuenta.id })).body.error.codigo).toBe('YA_PARTICIPA');
    expect(buzon).toHaveLength(1); // solo a quien no tenia cuenta
  });

  it('un RETIRADO no se agrega; y hay que indicar uno de los dos, no ambos', async () => {
    const id = await visita();
    const retirado = await enPadron({ estado: 'RETIRADO' });
    const res = await como(docente, 'post', `/api/solicitudes/${id}/participantes`, {
      padronId: retirado.id,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('PADRON_INVALIDO');

    const ambos = await como(docente, 'post', `/api/solicitudes/${id}/participantes`, {
      padronId: retirado.id,
      usuarioId: estudiante.id,
    });
    expect(ambos.status).toBe(400);
  });

  it('se quita por el id de su fila', async () => {
    const id = await visita();
    const fila = await enPadron();
    const res = await como(docente, 'post', `/api/solicitudes/${id}/participantes`, {
      padronId: fila.id,
    });
    const agregada = (res.body.data as Fila[]).find((p) => p.usuarioId === null);
    const quitada = await como(
      docente,
      'delete',
      `/api/solicitudes/${id}/participantes/${agregada?.id}`,
    );
    expect(quitada.status).toBe(200);
    expect(quitada.body.data).toHaveLength(1);
  });

  it('la base no acepta una fila sin cuenta ni padron, ni un LIDER sin cuenta', async () => {
    const id = await visita();
    await expect(
      prisma.participante.create({ data: { solicitudId: id, rol: 'INTEGRANTE' } }),
    ).rejects.toThrow();
    const fila = await enPadron();
    await expect(
      prisma.participante.create({ data: { solicitudId: id, padronId: fila.id, rol: 'LIDER' } }),
    ).rejects.toThrow();
  });

  it('cuenta para enviar, pero no tiene clases ni avisos hasta tener cuenta', async () => {
    const id = await visita();
    const fila = await enPadron();
    await como(docente, 'post', `/api/solicitudes/${id}/participantes`, { padronId: fila.id });
    const clases = await como(docente, 'get', `/api/solicitudes/${id}/clases-afectadas`);
    expect(clases.status).toBe(200);
    expect(clases.body.data).toMatchObject({ sinCuenta: 1 });
  });
});

describe('cuando crea su cuenta', () => {
  it('la solicitud ya esta en sus tramites y la puede ver', async () => {
    const id = await visita();
    const fila = await enPadron({ nombres: 'Carmen' });
    await como(docente, 'post', `/api/solicitudes/${id}/participantes`, { padronId: fila.id });
    buzon.length = 0;

    expect(
      (await request(app).post('/api/auth/registro/codigo').send({ correo: fila.correo })).status,
    ).toBe(200);
    const codigo = /Tu código es: (\d{6})/.exec(buzon.at(-1)?.texto ?? '')?.[1] ?? '';
    const registro = await request(app).post('/api/auth/registro').send({
      correo: fila.correo,
      codigo,
      password: 'una-clave-muy-larga',
      ciclo: 2,
      telefono: '987000222',
      intereses: [],
      tecnologias: [],
    });
    expect(registro.status, JSON.stringify(registro.body)).toBe(201);
    const nueva = (registro.body.data as { usuario: { id: number } }).usuario;

    const mias = await como(nueva, 'get', '/api/solicitudes/mias');
    expect(
      (mias.body.data as { solicitudes: { id: number }[] }).solicitudes.map((s) => s.id),
    ).toEqual([id]);
    expect((await como(nueva, 'get', `/api/solicitudes/${id}`)).status).toBe(200);
    const enBase = await prisma.participante.findFirstOrThrow({
      where: { solicitudId: id, padronId: fila.id },
    });
    expect(enBase.usuarioId).toBe(nueva.id);
  });
});

describe('GET /api/solicitudes/estudiantes', () => {
  it('busca en el padron (con y sin cuenta) y en las cuentas de estudiante, sin correos', async () => {
    await enPadron({ nombres: 'Zoila Pendiente' });
    const res = await como(docente, 'get', '/api/solicitudes/estudiantes?q=zoila');
    expect(res.status).toBe(200);
    const encontrados = res.body.data as Record<string, unknown>[];
    expect(encontrados).toHaveLength(1);
    expect(encontrados[0]).toMatchObject({
      usuarioId: null,
      nombres: 'Zoila Pendiente',
      apellidos: 'Huaman Rojas',
      anioIngreso: 2024,
    });
    expect(JSON.stringify(encontrados)).not.toContain('@');

    // Una cuenta de estudiante que no viene del padron (crearUsuario: "Nombre N Prueba").
    const cuentas = await como(docente, 'get', '/api/solicitudes/estudiantes?q=prueba');
    expect(
      (cuentas.body.data as { usuarioId: number | null }[]).some(
        (e) => e.usuarioId === estudiante.id,
      ),
    ).toBe(true);
    // Los docentes no salen.
    expect(
      (cuentas.body.data as { usuarioId: number | null }[]).some((e) => e.usuarioId === docente.id),
    ).toBe(false);
  });

  it('solo la usan quienes arman tramites grupales: estudiante, docente y tutor', async () => {
    for (const roles of [['ESTUDIANTE'], ['DOCENTE'], ['TUTOR']] as const) {
      const usuario = await crearUsuario([...roles]);
      expect((await como(usuario, 'get', '/api/solicitudes/estudiantes?q=zoila')).status).toBe(200);
    }
    for (const roles of [
      ['PROMOTOR'],
      ['DIRECTOR'],
      ['SECRETARIA'],
      ['DECANO'],
      ['ADMIN'],
    ] as const) {
      const usuario = await crearUsuario([...roles]);
      const res = await como(usuario, 'get', '/api/solicitudes/estudiantes?q=zoila');
      expect(res.status).toBe(403);
    }
  });

  it('pide al menos dos letras', async () => {
    expect((await como(docente, 'get', '/api/solicitudes/estudiantes?q=a')).status).toBe(400);
  });
});
