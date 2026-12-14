import type { Campo, EstadoSolicitud, TipoTramitePublico } from '@convoca/compartido';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { desconectarSemilla, sembrarTramites } from '../../prisma/seed.js';
import { desconectarPrisma, prisma } from '../../src/lib/prisma.js';
import { appDePruebas, crearUsuario, limpiarBase, tokenPara } from './ayudantes.js';

/** El año que viene: fechas que siempre quedan en el futuro, corra cuando corra. */
const PROXIMO = new Date().getUTCFullYear() + 1;

const app = appDePruebas();

type Persona =
  'estudiante' | 'companero' | 'ajeno' | 'docente' | 'tutor' | 'tutor2' | 'director' | 'secretaria';
const personas = {} as Record<Persona, { id: number }>;
const tokens = {} as Record<Persona, string>;
const tipos = new Map<string, TipoTramitePublico>();
let eventoVerificado = 0;
let eventoPendiente = 0;
let congresoVerificado = 0;
const ANIO = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric' }).format(
  new Date(),
);

const pedir = (metodo: 'get' | 'post' | 'patch' | 'delete', ruta: string, persona: Persona) =>
  request(app)[metodo](ruta).set('Authorization', tokens[persona]);

/** Respuestas validas para todos los campos que no son archivo. */
function datosDeEjemplo(campos: Campo[]): Record<string, unknown> {
  const datos: Record<string, unknown> = {};
  for (const campo of campos) {
    if (campo.tipo === 'texto') datos[campo.clave] = `Ejemplo de ${campo.etiqueta}`;
    if (campo.tipo === 'numero') datos[campo.clave] = 3;
    if (campo.tipo === 'fecha') datos[campo.clave] = `${PROXIMO}-01-15`;
    if (campo.tipo === 'seleccion') datos[campo.clave] = campo.opciones?.[0]?.valor;
    if (campo.tipo === 'booleano') datos[campo.clave] = true;
  }
  return datos;
}

/** Cuerpo valido para crear una solicitud del tipo dado. */
function cuerpoPara(codigo: string, cambios: Record<string, unknown> = {}) {
  const tipo = tipos.get(codigo);
  if (!tipo) throw new Error(`Tipo no sembrado: ${codigo}`);
  return {
    tipo: codigo,
    // Un evento de un tipo al que el tramite aplica (tipos_tramite.tipos_evento).
    ...(tipo.requiereEvento
      ? { eventoId: tipo.tiposEvento.includes('HACKATON') ? eventoVerificado : congresoVerificado }
      : {}),
    ...(tipo.permiteMonto ? { montoSolicitado: 850.5 } : {}),
    docenteResponsableId: personas.tutor.id,
    datos: datosDeEjemplo(tipo.esquemaCampos),
    ...cambios,
  };
}

async function crear(
  codigo: string,
  cambios: Record<string, unknown> = {},
  persona: Persona = 'estudiante',
): Promise<{ id: number; codigo: string }> {
  const res = await pedir('post', '/api/solicitudes', persona).send(cuerpoPara(codigo, cambios));
  if (res.status !== 201) throw new Error(`No se creo: ${JSON.stringify(res.body)}`);
  return res.body.data as { id: number; codigo: string };
}

/** Fuerza un estado (el envio todavia no tiene endpoint). */
async function ponerEstado(id: number, estado: EstadoSolicitud, pasoActual: number | null = 1) {
  await prisma.solicitud.update({ where: { id }, data: { estado, pasoActual } });
}

beforeAll(async () => {
  await limpiarBase();
  await sembrarTramites();

  const roles = {
    estudiante: 'ESTUDIANTE',
    companero: 'ESTUDIANTE',
    ajeno: 'ESTUDIANTE',
    docente: 'DOCENTE',
    tutor: 'TUTOR',
    tutor2: 'TUTOR',
    director: 'DIRECTOR',
    secretaria: 'SECRETARIA',
  } as const;
  for (const [nombre, rol] of Object.entries(roles) as [Persona, (typeof roles)[Persona]][]) {
    personas[nombre] = await crearUsuario([rol]);
    tokens[nombre] = await tokenPara(personas[nombre]);
  }

  const evento = (estado: 'VERIFICADO' | 'PENDIENTE', tipo: 'HACKATON' | 'CONGRESO' = 'HACKATON') =>
    prisma.evento.create({
      data: {
        titulo: `${tipo === 'HACKATON' ? 'Hackaton' : 'Congreso'} ${estado}`,
        tipo,
        descripcion: '-',
        organizador: '-',
        modalidad: 'VIRTUAL',
        fechaInicio: new Date(`${PROXIMO}-03-10T13:00:00Z`),
        fechaFin: new Date(`${PROXIMO}-03-11T13:00:00Z`),
        estado,
      },
    });
  eventoVerificado = (await evento('VERIFICADO')).id;
  eventoPendiente = (await evento('PENDIENTE')).id;
  congresoVerificado = (await evento('VERIFICADO', 'CONGRESO')).id;

  const catalogo = await pedir('get', '/api/tipos-tramite', 'estudiante');
  for (const tipo of catalogo.body.data as TipoTramitePublico[]) tipos.set(tipo.codigo, tipo);
});

afterAll(async () => {
  await desconectarPrisma();
  await desconectarSemilla();
});

// ===========================================================================

describe('GET /api/tipos-tramite', () => {
  it('lista los 7 tipos activos con su formulario y su cadena', () => {
    expect([...tipos.keys()].sort()).toEqual([
      'APOYO_ECONOMICO',
      'CONGRESO',
      'HACKATON',
      'JUSTIFICACION',
      'MOVILIDAD',
      'PRACTICAS',
      'VISITA_TECNICA',
    ]);
    const hackaton = tipos.get('HACKATON');
    expect(hackaton).toMatchObject({ requiereEvento: true, esGrupal: true, permiteMonto: false });
    expect(hackaton?.esquemaCampos.map((c) => c.clave)).toContain('constanciaInscripcion');
    expect(hackaton?.pasos.map((p) => p.rolAprobador)).toEqual(['TUTOR', 'DIRECTOR']);
  });

  it('GET /:codigo trae uno (sin importar mayusculas); uno inexistente da 404', async () => {
    const res = await pedir('get', '/api/tipos-tramite/apoyo_economico', 'estudiante');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ codigo: 'APOYO_ECONOMICO', permiteMonto: true });
    expect((await pedir('get', '/api/tipos-tramite/NO_EXISTE', 'estudiante')).status).toBe(404);
  });

  it('un tipo inactivo no aparece', async () => {
    await prisma.tipoTramite.update({ where: { codigo: 'PRACTICAS' }, data: { activo: false } });
    const res = await pedir('get', '/api/tipos-tramite', 'estudiante');
    expect((res.body.data as { codigo: string }[]).map((t) => t.codigo)).not.toContain('PRACTICAS');
    expect((await pedir('get', '/api/tipos-tramite/PRACTICAS', 'estudiante')).status).toBe(404);
    await prisma.tipoTramite.update({ where: { codigo: 'PRACTICAS' }, data: { activo: true } });
  });

  it('exige sesion', async () => {
    expect((await request(app).get('/api/tipos-tramite')).status).toBe(401);
  });
});

// ===========================================================================

describe('POST /api/solicitudes: una de cada tipo sembrado', () => {
  it.each([
    'HACKATON',
    'CONGRESO',
    'VISITA_TECNICA',
    'MOVILIDAD',
    'PRACTICAS',
    'APOYO_ECONOMICO',
    'JUSTIFICACION',
  ])('%s', async (codigo) => {
    const res = await pedir('post', '/api/solicitudes', 'estudiante').send(cuerpoPara(codigo));
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.data).toMatchObject({
      estado: 'BORRADOR',
      pasoActual: null,
      tipo: { codigo },
      solicitante: { id: personas.estudiante.id },
      docenteResponsable: { id: personas.tutor.id },
      participantes: [{ rol: 'LIDER', confirmado: true, usuarioId: personas.estudiante.id }],
      firmas: [],
      documentos: [],
    });
    expect(res.body.data.codigo).toMatch(new RegExp(`^${codigo}-${ANIO}-\\d{6}$`));
  });

  it('un borrador puede guardarse incompleto, pero lo que trae debe ser valido', async () => {
    const vacio = await pedir('post', '/api/solicitudes', 'estudiante').send(
      cuerpoPara('MOVILIDAD', { datos: {} }),
    );
    expect(vacio.status).toBe(201);

    const invalido = await pedir('post', '/api/solicitudes', 'estudiante').send(
      cuerpoPara('MOVILIDAD', { datos: { fechaInicio: 'el lunes' } }),
    );
    expect(invalido.status).toBe(400);
    expect(invalido.body.error.codigo).toBe('DATOS_INVALIDOS');

    const extra = await pedir('post', '/api/solicitudes', 'estudiante').send(
      cuerpoPara('MOVILIDAD', { datos: { campoInventado: 1 } }),
    );
    expect(extra.body.error.codigo).toBe('DATOS_INVALIDOS');
  });

  it('un archivo de los datos debe ser un documento de la propia solicitud', async () => {
    const res = await pedir('post', '/api/solicitudes', 'estudiante').send(
      cuerpoPara('JUSTIFICACION', { datos: { sustento: 999 } }),
    );
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('ARCHIVO_INVALIDO');
  });

  it('el docente responsable debe tener rol DOCENTE o TUTOR', async () => {
    const res = await pedir('post', '/api/solicitudes', 'estudiante').send(
      cuerpoPara('CONGRESO', { docenteResponsableId: personas.secretaria.id }),
    );
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('DOCENTE_RESPONSABLE_SIN_ROL');
  });

  it('un tipo inexistente da 400', async () => {
    const res = await pedir('post', '/api/solicitudes', 'estudiante').send({ tipo: 'FIESTA' });
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('TIPO_INVALIDO');
  });
});

// ===========================================================================

describe('regla 1: codigo correlativo TIPO-ANIO-000001 por tipo y anio', () => {
  const numero = (codigo: string): number => Number(codigo.split('-').at(-1));
  const formato = (tipo: string, n: number): string =>
    `${tipo}-${ANIO}-${String(n).padStart(6, '0')}`;

  it('numera en orden, por separado para cada tipo, y no reusa numeros borrados', async () => {
    const a = await crear('CONGRESO');
    const b = await crear('CONGRESO');
    const m1 = await crear('MOVILIDAD');
    const m2 = await crear('MOVILIDAD');
    expect(b.codigo).toBe(formato('CONGRESO', numero(a.codigo) + 1));
    expect(m2.codigo).toBe(formato('MOVILIDAD', numero(m1.codigo) + 1));

    await pedir('delete', `/api/solicitudes/${b.id}`, 'estudiante');
    expect((await crear('CONGRESO')).codigo).toBe(formato('CONGRESO', numero(b.codigo) + 1));
  });

  it('el primer codigo de un tipo en el anio es 000001', async () => {
    const res = await pedir('get', '/api/tipos-tramite/PRACTICAS', 'estudiante');
    expect(res.status).toBe(200);
    const tipo = await prisma.tipoTramite.findUniqueOrThrow({ where: { codigo: 'PRACTICAS' } });
    const primera = await prisma.solicitud.findFirstOrThrow({
      where: { tipoTramiteId: tipo.id },
      orderBy: { id: 'asc' },
    });
    expect(primera.codigo).toBe(formato('PRACTICAS', 1));
  });

  it('creaciones simultaneas del mismo tipo nunca repiten codigo', async () => {
    const respuestas = await Promise.all(
      Array.from({ length: 12 }, () =>
        pedir('post', '/api/solicitudes', 'estudiante').send(cuerpoPara('PRACTICAS')),
      ),
    );
    expect(respuestas.map((r) => r.status)).toEqual(Array(12).fill(201));
    const numeros = respuestas
      .map((r) => numero((r.body.data as { codigo: string }).codigo))
      .sort((x, y) => x - y);
    expect(new Set(numeros).size).toBe(12);
    // Consecutivos: ninguno se repitio ni se salto.
    const primero = numeros[0] ?? 0;
    expect(numeros).toEqual(Array.from({ length: 12 }, (_, i) => primero + i));
  });
});

describe('regla 2: si el tipo requiereEvento, el evento es obligatorio y VERIFICADO', () => {
  it('sin evento falla', async () => {
    const { eventoId: _e, ...sinEvento } = cuerpoPara('HACKATON');
    const res = await pedir('post', '/api/solicitudes', 'estudiante').send(sinEvento);
    expect(res.status).toBe(400);
  });

  it('con un evento PENDIENTE falla con 409', async () => {
    const res = await pedir('post', '/api/solicitudes', 'estudiante').send(
      cuerpoPara('HACKATON', { eventoId: eventoPendiente }),
    );
    expect(res.status).toBe(409);
    expect(res.body.error.codigo).toBe('EVENTO_NO_VERIFICADO');
  });

  it('con un evento inexistente falla', async () => {
    const res = await pedir('post', '/api/solicitudes', 'estudiante').send(
      cuerpoPara('HACKATON', { eventoId: 999_999 }),
    );
    expect(res.body.error.codigo).toBe('EVENTO_INVALIDO');
  });

  it('no se le puede quitar el evento al editar', async () => {
    const { id } = await crear('HACKATON');
    const res = await pedir('patch', `/api/solicitudes/${id}`, 'estudiante').send({
      eventoId: null,
    });
    expect(res.status).toBe(400);
  });
});

describe('regla 3: el solicitante es LIDER y no puede quitarse', () => {
  it('en un tramite grupal entra como LIDER y no se puede quitar a si mismo', async () => {
    const { id } = await crear('VISITA_TECNICA');
    const detalle = await pedir('get', `/api/solicitudes/${id}`, 'estudiante');
    const participantes = detalle.body.data.participantes as { id: number }[];
    expect(participantes).toEqual([
      expect.objectContaining({ rol: 'LIDER', usuarioId: personas.estudiante.id }),
    ]);

    const res = await pedir(
      'delete',
      `/api/solicitudes/${id}/participantes/${participantes[0]?.id}`,
      'estudiante',
    );
    expect(res.status).toBe(409);
    expect(res.body.error.codigo).toBe('NO_PUEDE_QUITARSE');
  });

  it('en un tramite individual tambien figura como LIDER, pero no admite mas participantes', async () => {
    const { id } = await crear('MOVILIDAD');
    const res = await pedir('post', `/api/solicitudes/${id}/participantes`, 'estudiante').send({
      usuarioId: personas.companero.id,
    });
    expect(res.status).toBe(409);
    expect(res.body.error.codigo).toBe('TRAMITE_INDIVIDUAL');
  });
});

describe('regla 4: si el tipo permiteMonto, el monto es opcional y mayor que cero', () => {
  it.each([0, -50])('falla con monto %d', async (monto) => {
    const res = await pedir('post', '/api/solicitudes', 'estudiante').send(
      cuerpoPara('APOYO_ECONOMICO', { montoSolicitado: monto }),
    );
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('VALIDACION');
  });

  it('sin monto o con monto positivo funciona', async () => {
    const { montoSolicitado: _m, ...sinMonto } = cuerpoPara('APOYO_ECONOMICO');
    expect((await pedir('post', '/api/solicitudes', 'estudiante').send(sinMonto)).status).toBe(201);
    const conMonto = await pedir('post', '/api/solicitudes', 'estudiante').send(
      cuerpoPara('APOYO_ECONOMICO', { montoSolicitado: 1200.75 }),
    );
    expect(conMonto.body.data.montoSolicitado).toBe('1200.75');
  });

  it('un tipo que no admite monto lo rechaza', async () => {
    const res = await pedir('post', '/api/solicitudes', 'estudiante').send(
      cuerpoPara('CONGRESO', { montoSolicitado: 100 }),
    );
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('MONTO_NO_PERMITIDO');
  });
});

describe('regla 5: editar o borrar fuera de BORRADOR u OBSERVADA da 409', () => {
  it('editar en BORRADOR y en OBSERVADA funciona; datos se mezcla campo por campo', async () => {
    const { id } = await crear('JUSTIFICACION');
    const borrador = await pedir('patch', `/api/solicitudes/${id}`, 'estudiante').send({
      datos: { detalle: 'Solo el detalle' },
    });
    expect(borrador.status).toBe(200);
    // Lo que ya estaba guardado (motivo, de la creacion) se conserva.
    expect(borrador.body.data.datos).toMatchObject({
      detalle: 'Solo el detalle',
      motivo: 'EVENTO_ACADEMICO',
    });

    const mezcla = await pedir('patch', `/api/solicitudes/${id}`, 'estudiante').send({
      datos: { motivo: 'SALUD' },
    });
    expect(mezcla.body.data.datos).toMatchObject({ detalle: 'Solo el detalle', motivo: 'SALUD' });
    // null borra el campo.
    const borrado = await pedir('patch', `/api/solicitudes/${id}`, 'estudiante').send({
      datos: { detalle: null },
    });
    expect(borrado.body.data.datos).not.toHaveProperty('detalle');
    expect(borrado.body.data.datos).toMatchObject({ motivo: 'SALUD' });

    await ponerEstado(id, 'OBSERVADA');
    const observada = await pedir('patch', `/api/solicitudes/${id}`, 'estudiante').send({
      docenteResponsableId: personas.docente.id,
    });
    expect(observada.status).toBe(200);
    expect(observada.body.data.docenteResponsable.id).toBe(personas.docente.id);
  });

  it.each(['ENVIADA', 'EN_REVISION', 'APROBADA', 'RECHAZADA'] as const)(
    'en %s, editar da 409',
    async (estado) => {
      const { id } = await crear('JUSTIFICACION');
      await ponerEstado(id, estado, estado === 'APROBADA' || estado === 'RECHAZADA' ? null : 1);
      const res = await pedir('patch', `/api/solicitudes/${id}`, 'estudiante').send({
        datos: {},
      });
      expect(res.status).toBe(409);
      expect(res.body.error.codigo).toBe('ESTADO_NO_EDITABLE');
    },
  );

  it('borrar solo en BORRADOR: en OBSERVADA o ENVIADA da 409', async () => {
    const { id } = await crear('JUSTIFICACION');
    await ponerEstado(id, 'OBSERVADA');
    expect((await pedir('delete', `/api/solicitudes/${id}`, 'estudiante')).status).toBe(409);
    await ponerEstado(id, 'ENVIADA');
    expect((await pedir('delete', `/api/solicitudes/${id}`, 'estudiante')).status).toBe(409);
  });

  it('borrar un BORRADOR lo elimina con sus participantes', async () => {
    const { id } = await crear('VISITA_TECNICA');
    await pedir('post', `/api/solicitudes/${id}/participantes`, 'estudiante').send({
      usuarioId: personas.companero.id,
    });
    const res = await pedir('delete', `/api/solicitudes/${id}`, 'estudiante');
    expect(res.body).toEqual({ data: { id, eliminada: true } });
    expect((await pedir('get', `/api/solicitudes/${id}`, 'estudiante')).status).toBe(404);
    expect(await prisma.participante.count({ where: { solicitudId: id } })).toBe(0);
  });

  it('quien la ve pero no es el solicitante recibe 403 al editar', async () => {
    const { id } = await crear('VISITA_TECNICA');
    await pedir('post', `/api/solicitudes/${id}/participantes`, 'estudiante').send({
      usuarioId: personas.companero.id,
    });
    const res = await pedir('patch', `/api/solicitudes/${id}`, 'companero').send({ datos: {} });
    expect(res.status).toBe(403);
    expect((await pedir('delete', `/api/solicitudes/${id}`, 'companero')).status).toBe(403);
  });
});

describe('regla 6: participantes', () => {
  it('el solicitante agrega y quita integrantes y docentes acompanantes', async () => {
    const { id } = await crear('VISITA_TECNICA');
    const agregado = await pedir('post', `/api/solicitudes/${id}/participantes`, 'estudiante').send(
      { usuarioId: personas.companero.id },
    );
    expect(agregado.status).toBe(201);
    const docente = await pedir('post', `/api/solicitudes/${id}/participantes`, 'estudiante').send({
      usuarioId: personas.docente.id,
      rol: 'DOCENTE_ACOMPANANTE',
    });
    const filas = docente.body.data as { id: number; rol: string; usuarioId: number }[];
    expect(filas.map((p) => p.rol)).toEqual(['LIDER', 'INTEGRANTE', 'DOCENTE_ACOMPANANTE']);
    const companero = filas.find((p) => p.usuarioId === personas.companero.id);

    const quitado = await pedir(
      'delete',
      `/api/solicitudes/${id}/participantes/${companero?.id}`,
      'estudiante',
    );
    expect(quitado.status).toBe(200);
    expect(quitado.body.data).toHaveLength(2);
  });

  it('un usuario no puede figurar dos veces', async () => {
    const { id } = await crear('VISITA_TECNICA');
    const agregar = () =>
      pedir('post', `/api/solicitudes/${id}/participantes`, 'estudiante').send({
        usuarioId: personas.companero.id,
      });
    expect((await agregar()).status).toBe(201);
    const otra = await agregar();
    expect(otra.status).toBe(409);
    expect(otra.body.error.codigo).toBe('YA_PARTICIPA');

    const elMismo = await pedir('post', `/api/solicitudes/${id}/participantes`, 'estudiante').send({
      usuarioId: personas.estudiante.id,
    });
    expect(elMismo.body.error.codigo).toBe('YA_PARTICIPA');
  });

  it('solo los gestiona el solicitante: un participante recibe 403 y un ajeno 404', async () => {
    const { id } = await crear('VISITA_TECNICA');
    await pedir('post', `/api/solicitudes/${id}/participantes`, 'estudiante').send({
      usuarioId: personas.companero.id,
    });
    const cuerpo = { usuarioId: personas.ajeno.id };
    expect(
      (await pedir('post', `/api/solicitudes/${id}/participantes`, 'companero').send(cuerpo))
        .status,
    ).toBe(403);
    expect(
      (await pedir('post', `/api/solicitudes/${id}/participantes`, 'ajeno').send(cuerpo)).status,
    ).toBe(404);
  });

  it('fuera de BORRADOR u OBSERVADA da 409', async () => {
    const { id } = await crear('VISITA_TECNICA');
    await ponerEstado(id, 'ENVIADA');
    const res = await pedir('post', `/api/solicitudes/${id}/participantes`, 'estudiante').send({
      usuarioId: personas.companero.id,
    });
    expect(res.status).toBe(409);
    expect(res.body.error.codigo).toBe('ESTADO_NO_EDITABLE');

    await ponerEstado(id, 'OBSERVADA');
    const enObservada = await pedir(
      'post',
      `/api/solicitudes/${id}/participantes`,
      'estudiante',
    ).send({ usuarioId: personas.companero.id });
    expect(enObservada.status).toBe(201);
  });

  it('el rol debe corresponder: un integrante es estudiante, un acompanante es docente', async () => {
    const { id } = await crear('VISITA_TECNICA');
    const integranteDocente = await pedir(
      'post',
      `/api/solicitudes/${id}/participantes`,
      'estudiante',
    ).send({ usuarioId: personas.docente.id });
    expect(integranteDocente.body.error.codigo).toBe('ROL_INCOMPATIBLE');
    const acompananteEstudiante = await pedir(
      'post',
      `/api/solicitudes/${id}/participantes`,
      'estudiante',
    ).send({ usuarioId: personas.companero.id, rol: 'DOCENTE_ACOMPANANTE' });
    expect(acompananteEstudiante.body.error.codigo).toBe('ROL_INCOMPATIBLE');
  });

  it('quitar a quien no figura da 404', async () => {
    const { id } = await crear('VISITA_TECNICA');
    const res = await pedir('delete', `/api/solicitudes/${id}/participantes/999999`, 'estudiante');
    expect(res.status).toBe(404);
  });
});

// ===========================================================================

describe('GET /api/solicitudes/:id: quien ve el detalle', () => {
  let id = 0;

  beforeAll(async () => {
    // HACKATON: cadena TUTOR -> DIRECTOR, con `tutor` como docente responsable.
    ({ id } = await crear('HACKATON'));
    await pedir('post', `/api/solicitudes/${id}/participantes`, 'estudiante').send({
      usuarioId: personas.companero.id,
    });
    await ponerEstado(id, 'ENVIADA', 1);
  });

  it.each<[Persona, number, string]>([
    ['estudiante', 200, 'solicitante'],
    ['companero', 200, 'participante'],
    ['tutor', 200, 'debe firmar el paso actual'],
    ['director', 200, 'DIRECTOR ve todas'],
    ['ajeno', 404, 'estudiante ajeno'],
    ['tutor2', 404, 'tutor que no es el responsable'],
    ['docente', 404, 'docente sin relacion'],
    ['secretaria', 404, 'SECRETARIA no esta en la cadena'],
  ])('%s = %i (%s)', async (persona, esperado) => {
    const res = await pedir('get', `/api/solicitudes/${id}`, persona);
    expect(res.status).toBe(esperado);
    if (esperado === 404) {
      expect(res.body.error.codigo).toBe('NO_ENCONTRADO');
    }
  });

  it('trae tipo, evento, participantes, firmas y documentos', async () => {
    await prisma.aprobacion.create({
      data: {
        solicitudId: id,
        paso: 1,
        aprobadorId: personas.tutor.id,
        decision: 'APROBADA',
        comentario: 'Conforme',
        hashFirma: 'x',
      },
    });
    await prisma.documento.create({
      data: { solicitudId: id, tipo: 'ADJUNTO', archivoUrl: 'pruebas/a.pdf', hash: 'h' },
    });

    const res = await pedir('get', `/api/solicitudes/${id}`, 'estudiante');
    expect(res.body.data).toMatchObject({
      tipo: { codigo: 'HACKATON', pasos: [{ orden: 1, rolAprobador: 'TUTOR' }, { orden: 2 }] },
      evento: { id: eventoVerificado, titulo: 'Hackaton VERIFICADO' },
      participantes: [
        { rol: 'LIDER', usuarioId: personas.estudiante.id },
        { rol: 'INTEGRANTE', usuarioId: personas.companero.id },
      ],
      firmas: [
        {
          paso: 1,
          decision: 'APROBADA',
          comentario: 'Conforme',
          aprobador: { id: personas.tutor.id },
        },
      ],
      documentos: [{ tipo: 'ADJUNTO', plantillaId: null }],
    });
  });

  it('un id inexistente tambien da 404', async () => {
    expect((await pedir('get', '/api/solicitudes/999999', 'director')).status).toBe(404);
  });
});

// ===========================================================================

describe('GET /api/solicitudes/mias', () => {
  it('trae las propias y aquellas donde participa, con filtros por estado y tipo', async () => {
    const propia = await crear('CONGRESO', {}, 'ajeno');
    const grupal = await crear('VISITA_TECNICA');
    await pedir('post', `/api/solicitudes/${grupal.id}/participantes`, 'estudiante').send({
      usuarioId: personas.ajeno.id,
    });
    await ponerEstado(propia.id, 'OBSERVADA');

    const todas = await pedir('get', '/api/solicitudes/mias?limite=100', 'ajeno');
    const resumen = todas.body.data.solicitudes as { id: number; miRol: string }[];
    expect(resumen.map((s) => [s.id, s.miRol])).toEqual([
      [grupal.id, 'PARTICIPANTE'],
      [propia.id, 'SOLICITANTE'],
    ]);

    const observadas = await pedir('get', '/api/solicitudes/mias?estado=OBSERVADA', 'ajeno');
    expect((observadas.body.data.solicitudes as { id: number }[]).map((s) => s.id)).toEqual([
      propia.id,
    ]);
    const visitas = await pedir('get', '/api/solicitudes/mias?tipo=visita_tecnica', 'ajeno');
    expect((visitas.body.data.solicitudes as { id: number }[]).map((s) => s.id)).toEqual([
      grupal.id,
    ]);
  });

  it('pagina por cursor sin repetir ni saltar', async () => {
    const propias = await prisma.solicitud.findMany({
      where: { solicitanteId: personas.estudiante.id },
      orderBy: [{ creadaEn: 'desc' }, { id: 'desc' }],
      select: { id: true },
    });
    const vistos: number[] = [];
    let cursor: string | null = null;
    do {
      const ruta: string = `/api/solicitudes/mias?limite=4${cursor ? `&cursor=${cursor}` : ''}`;
      const res = await pedir('get', ruta, 'estudiante');
      vistos.push(...(res.body.data.solicitudes as { id: number }[]).map((s) => s.id));
      cursor = res.body.data.siguienteCursor as string | null;
    } while (cursor);
    expect(vistos).toEqual(propias.map((s) => s.id));
    expect(propias.length).toBeGreaterThan(8);
  });

  it('valida los filtros', async () => {
    expect((await pedir('get', '/api/solicitudes/mias?estado=PERDIDA', 'ajeno')).status).toBe(400);
    expect((await pedir('get', '/api/solicitudes/mias?cursor=basura', 'ajeno')).status).toBe(400);
  });
});

// ===========================================================================

describe('GET /api/tipos-tramite: cuanto suele tardar cada tipo', () => {
  it('da la mediana del envio -> ultima firma de los aprobados; sin aprobados, null', async () => {
    const enviada = new Date('2026-05-04T14:00:00Z');
    // Uno trabado (400 h) no infla la cifra: la mediana de 24, 36 y 400 es 36.
    for (const horas of [24, 36, 400]) {
      const { id } = await crear('MOVILIDAD');
      await prisma.solicitud.update({
        where: { id },
        data: { estado: 'APROBADA', pasoActual: null, enviadaEn: enviada },
      });
      await prisma.aprobacion.create({
        data: {
          solicitudId: id,
          paso: 1,
          aprobadorId: personas.director.id,
          decision: 'APROBADA',
          firmadaEn: new Date(enviada.getTime() + horas * 3_600_000),
          hashFirma: 'prueba',
        },
      });
    }
    // Una observada no cuenta, aunque tenga firmas.
    const { id: observada } = await crear('MOVILIDAD');
    await prisma.solicitud.update({
      where: { id: observada },
      data: { estado: 'OBSERVADA', enviadaEn: enviada },
    });

    const res = await pedir('get', '/api/tipos-tramite', 'estudiante');
    const tipos = res.body.data as { codigo: string; medianaHoras: number | null }[];
    expect(tipos.find((t) => t.codigo === 'MOVILIDAD')?.medianaHoras).toBe(36);
    expect(tipos.find((t) => t.codigo === 'PRACTICAS')?.medianaHoras).toBeNull();
  });
});

describe('GET /api/solicitudes/mias: la mini linea', () => {
  it('trae el estado de cada paso de la cadena', async () => {
    const { id } = await crear('HACKATON');
    await ponerEstado(id, 'OBSERVADA', 1);
    const res = await pedir('get', '/api/solicitudes/mias?tipo=hackaton', 'estudiante');
    const fila = (res.body.data.solicitudes as { id: number; pasos: unknown[] }[]).find(
      (s) => s.id === id,
    );
    expect(fila?.pasos).toEqual([
      { orden: 1, rol: 'TUTOR', estado: 'observado' },
      { orden: 2, rol: 'DIRECTOR', estado: 'pendiente' },
    ]);
  });
});
