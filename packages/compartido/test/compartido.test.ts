import { describe, expect, it } from 'vitest';
import {
  EstadoSolicitud,
  crearEventoSchema,
  normalizarEtiqueta,
  construirEsquemaDatos,
  esquemaCamposSchema,
  type Campo,
  imagenExternaAdmitida,
} from '../src/index.js';

describe('normalizarEtiqueta', () => {
  it.each([
    ['Inteligencia Artificial', 'inteligencia artificial'],
    ['  MINERÍA  ', 'mineria'],
    ['Ñandú', 'nandu'],
    ['Diseño   UX/UI', 'diseno ux/ui'],
    ['Ciberseguridad\ty Redes', 'ciberseguridad y redes'],
  ])('%s -> %s', (entrada, esperado) => {
    expect(normalizarEtiqueta(entrada)).toBe(esperado);
  });
});

describe('enums', () => {
  it('salen del schema de Prisma', () => {
    expect(Object.keys(EstadoSolicitud)).toEqual([
      'BORRADOR',
      'ENVIADA',
      'EN_REVISION',
      'OBSERVADA',
      'RECHAZADA',
      'APROBADA',
      'EN_CURSO',
      'CERRADA',
    ]);
  });
});

describe('crearEventoSchema', () => {
  it('normaliza etiquetas y valida las fechas', () => {
    const base = {
      titulo: 'Hackaton',
      tipo: 'HACKATON',
      descripcion: 'x',
      organizador: 'y',
      modalidad: 'VIRTUAL',
      fechaInicio: '2027-03-10T13:00:00Z',
      fechaFin: '2027-03-11T13:00:00Z',
    };
    expect(crearEventoSchema.parse({ ...base, etiquetas: ['IA', 'ia'] }).etiquetas).toEqual(['ia']);
    expect(crearEventoSchema.safeParse({ ...base, fechaFin: '2027-03-09T00:00:00Z' }).success).toBe(
      false,
    );
  });
});

describe('construirEsquemaDatos', () => {
  const opciones = [
    { valor: 'SALUD', etiqueta: 'Salud' },
    { valor: 'OTRO', etiqueta: 'Otro' },
  ];
  // Un campo de cada tipo, obligatorio y opcional.
  const campos: Campo[] = [
    { clave: 'titulo', etiqueta: 'Titulo', tipo: 'texto', obligatorio: true },
    { clave: 'nota', etiqueta: 'Nota', tipo: 'texto', obligatorio: false },
    { clave: 'horas', etiqueta: 'Horas', tipo: 'numero', obligatorio: true },
    { clave: 'creditos', etiqueta: 'Creditos', tipo: 'numero', obligatorio: false },
    { clave: 'desde', etiqueta: 'Desde', tipo: 'fecha', obligatorio: true },
    { clave: 'hasta', etiqueta: 'Hasta', tipo: 'fecha', obligatorio: false },
    { clave: 'motivo', etiqueta: 'Motivo', tipo: 'seleccion', obligatorio: true, opciones },
    { clave: 'otro', etiqueta: 'Otro', tipo: 'seleccion', obligatorio: false, opciones },
    { clave: 'acepta', etiqueta: 'Acepta', tipo: 'booleano', obligatorio: true },
    { clave: 'viaja', etiqueta: 'Viaja', tipo: 'booleano', obligatorio: false },
    { clave: 'carta', etiqueta: 'Carta', tipo: 'archivo', obligatorio: true },
    { clave: 'anexo', etiqueta: 'Anexo', tipo: 'archivo', obligatorio: false },
  ];
  const completo = {
    titulo: 'Hackaton',
    nota: 'Con equipo',
    horas: 12.5,
    creditos: 0,
    desde: '2027-03-01',
    hasta: '2027-03-02',
    motivo: 'SALUD',
    otro: 'OTRO',
    acepta: false,
    viaja: true,
    carta: 7,
    anexo: 8,
  };
  const minimo: Record<string, unknown> = {
    titulo: 'H',
    horas: 1,
    desde: '2027-03-01',
    motivo: 'SALUD',
    acepta: true,
    carta: 7,
  };
  const esquema = construirEsquemaDatos(campos);

  it('acepta todos los campos', () => {
    expect(esquema.parse(completo)).toEqual(completo);
  });

  it('los opcionales pueden faltar, o venir como "" o null (cuentan como ausentes)', () => {
    expect(esquema.parse(minimo)).toEqual(minimo);
    expect(esquema.parse({ ...minimo, nota: '', creditos: null, viaja: null })).toEqual(minimo);
  });

  it.each([
    ['texto', 'titulo'],
    ['numero', 'horas'],
    ['fecha', 'desde'],
    ['seleccion', 'motivo'],
    ['booleano', 'acepta'],
    ['archivo', 'carta'],
  ])('un %s obligatorio no puede faltar', (_tipo, clave) => {
    const sinCampo = Object.fromEntries(Object.entries(minimo).filter(([k]) => k !== clave));
    const resultado = esquema.safeParse(sinCampo);
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0]?.path).toEqual([clave]);
  });

  it.each<[string, Record<string, unknown>]>([
    ['texto vacio', { titulo: '   ' }],
    ['texto que no es texto', { titulo: 5 }],
    ['numero como texto', { horas: '12' }],
    ['numero infinito', { horas: Number.POSITIVE_INFINITY }],
    ['fecha con otro formato', { desde: '01/03/2027' }],
    ['fecha imposible', { desde: '2027-02-30' }],
    ['opcion que no existe', { motivo: 'VACACIONES' }],
    ['booleano como texto', { acepta: 'si' }],
    ['archivo que no es un id', { carta: 'carta.pdf' }],
    ['archivo con id negativo', { carta: -1 }],
    ['opcional con tipo incorrecto', { creditos: 'muchos' }],
    ['clave que el formulario no tiene', { extra: 1 }],
  ])('rechaza: %s', (_caso, cambio) => {
    expect(esquema.safeParse({ ...minimo, ...cambio }).success).toBe(false);
  });

  it('en modo parcial (borrador) nada es obligatorio, pero los tipos se revisan', () => {
    const parcial = construirEsquemaDatos(campos, { parcial: true });
    expect(parcial.parse({})).toEqual({});
    expect(parcial.parse({ titulo: 'Solo esto' })).toEqual({ titulo: 'Solo esto' });
    expect(parcial.safeParse({ horas: 'doce' }).success).toBe(false);
    expect(parcial.safeParse({ extra: 1 }).success).toBe(false);
  });
});

describe('esquemaCamposSchema', () => {
  it('rechaza una seleccion sin opciones y claves repetidas', () => {
    const texto = { clave: 'a', etiqueta: 'A', tipo: 'texto', obligatorio: true };
    expect(esquemaCamposSchema.safeParse([texto]).success).toBe(true);
    expect(esquemaCamposSchema.safeParse([texto, texto]).success).toBe(false);
    expect(
      esquemaCamposSchema.safeParse([{ ...texto, tipo: 'seleccion', opciones: [] }]).success,
    ).toBe(false);
  });
});

describe('imagenExternaAdmitida', () => {
  const cdn = 'https://d112y698adiu2z.cloudfront.net/photos/a/medium_square.png';
  it('admite https de un dominio de la lista', () => {
    expect(imagenExternaAdmitida(cdn)).toBe(cdn);
    expect(imagenExternaAdmitida('https://D112Y698ADIU2Z.cloudfront.net/x.png')).not.toBeNull();
  });
  it('rechaza http, otro dominio, usuario en la URL, subdominio parecido y puerto', () => {
    for (const url of [
      'http://d112y698adiu2z.cloudfront.net/x.png',
      'https://otro.example/x.png',
      'https://d112y698adiu2z.cloudfront.net@malo.example/x.png',
      'https://d112y698adiu2z.cloudfront.net.malo.example/x.png',
      'https://d112y698adiu2z.cloudfront.net:8443/x.png',
      'javascript:alert(1)',
      '',
      null,
    ]) {
      expect(imagenExternaAdmitida(url), String(url)).toBeNull();
    }
  });
});
