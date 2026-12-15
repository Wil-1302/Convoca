import { describe, expect, it } from 'vitest';
import {
  anioDeCodigo,
  clasificarFilas,
  contarClases,
  correoInstitucional,
  esCorreoInstitucional,
  nombrePropio,
  separarApellidos,
  completarRegistroSchema,
  contrasenaSchema,
  type ExistenteEnPadron,
  type FilaPadron,
} from '../src/index.js';

// Todos los nombres son inventados.

describe('correoInstitucional (regla de la UNDAC)', () => {
  it.each([
    // inicial del primer nombre + paterno + inicial del materno
    [{ nombres: 'Rosa Elena', apellidoPaterno: 'Quispe', apellidoMaterno: 'Mamani' }, 'rquispem'],
    // tildes
    [{ nombres: 'Ángel', apellidoPaterno: 'Huamán', apellidoMaterno: 'Ríos' }, 'ahuamanr'],
    // ñ como n
    [{ nombres: 'Iñigo', apellidoPaterno: 'Peña', apellidoMaterno: 'Ñaupari' }, 'ipenan'],
    // apellidos compuestos, sin espacios
    [{ nombres: 'Lucia', apellidoPaterno: 'De la Cruz', apellidoMaterno: 'Soto' }, 'ldelacruzs'],
    [{ nombres: 'Marco', apellidoPaterno: 'Rojas', apellidoMaterno: 'Del Valle' }, 'mrojasd'],
    // espacios sobrantes y mayusculas
    [
      { nombres: '  CARLOS   ALBERTO ', apellidoPaterno: ' TORRES  ', apellidoMaterno: ' LIMA ' },
      'ctorresl',
    ],
    // sin apellido materno
    [{ nombres: 'Ana', apellidoPaterno: 'Paucar', apellidoMaterno: null }, 'apaucar'],
    // guion y apostrofo fuera
    [
      { nombres: 'Jose', apellidoPaterno: "D'Angelo-Ruiz", apellidoMaterno: 'Vega' },
      'jdangeloruizv',
    ],
  ])('%o -> %s@undac.edu.pe', (persona, usuario) => {
    expect(correoInstitucional(persona)).toBe(`${usuario}@undac.edu.pe`);
  });

  it('reconoce el dominio sin importar mayusculas ni espacios', () => {
    expect(esCorreoInstitucional(' AQUISPEM@UNDAC.EDU.PE ')).toBe(true);
    expect(esCorreoInstitucional('aquispem@gmail.com')).toBe(false);
    expect(esCorreoInstitucional('aquispem@undac.edu.pe.evil.com')).toBe(false);
  });
});

describe('nombres y apellidos', () => {
  it.each([
    ['DE LA CRUZ', 'De la Cruz'],
    ['brayan  RIVALDO', 'Brayan Rivaldo'],
    ['MARÍA DE LOS ÁNGELES', 'María de los Ángeles'],
    ['ÑAUPARI', 'Ñaupari'],
  ])('nombrePropio(%s) = %s', (entrada, esperado) => {
    expect(nombrePropio(entrada)).toBe(esperado);
  });

  it.each([
    ['QUISPE MAMANI', 'Quispe', 'Mamani'],
    ['DE LA CRUZ QUISPE', 'De la Cruz', 'Quispe'],
    ['ROJAS DEL VALLE', 'Rojas', 'Del Valle'],
    ['DE LA ROSA DE LA CRUZ', 'De la Rosa', 'De la Cruz'],
    ['PAUCAR', 'Paucar', null],
  ])('separarApellidos(%s)', (entrada, paterno, materno) => {
    expect(separarApellidos(entrada)).toEqual({
      apellidoPaterno: paterno,
      apellidoMaterno: materno,
    });
  });

  it.each([
    ['2304403040', 2023],
    ['9901234567', 1999],
    ['230440304', null],
    ['23A4403040', null],
  ])('anioDeCodigo(%s) = %s', (codigo, anio) => {
    expect(anioDeCodigo(codigo)).toBe(anio);
  });
});

const fila = (datos: Partial<FilaPadron>): FilaPadron => ({
  origen: '',
  apellidoPaterno: 'Quispe',
  apellidoMaterno: 'Mamani',
  nombres: 'Rosa',
  correo: null,
  anioIngreso: 2023,
  tipo: 'ESTUDIANTE',
  ...datos,
});

describe('clasificarFilas (vista previa de la importacion)', () => {
  const vacio = new Map<string, ExistenteEnPadron>();

  it('nueva: genera el correo con la regla y normaliza el nombre', () => {
    const [r] = clasificarFilas(
      [fila({ apellidoPaterno: 'DE LA CRUZ', nombres: 'LUCIA  MARIA' })],
      vacio,
      2026,
    );
    expect(r).toMatchObject({
      clase: 'NUEVA',
      apellidoPaterno: 'De la Cruz',
      nombres: 'Lucia Maria',
      correo: 'ldelacruzm@undac.edu.pe',
      correoGenerado: true,
      apellidoCompuesto: true,
    });
  });

  it('respeta el correo que trae la fila (en minusculas)', () => {
    const [r] = clasificarFilas([fila({ correo: ' RQuispe2@UNDAC.edu.pe ' })], vacio, 2026);
    expect(r).toMatchObject({
      clase: 'NUEVA',
      correo: 'rquispe2@undac.edu.pe',
      correoGenerado: false,
    });
  });

  it('correo repetido dentro del archivo: marca las dos filas y dice con quien choca', () => {
    const filas = clasificarFilas(
      [
        fila({ origen: 'a.pdf · fila 1', apellidoMaterno: 'Cutipa', nombres: 'Juan' }),
        fila({ origen: 'a.pdf · fila 2', apellidoMaterno: 'Crispin', nombres: 'Jorge' }),
      ],
      vacio,
      2026,
    );
    expect(filas.map((f) => f.clase)).toEqual(['CORREO_REPETIDO', 'CORREO_REPETIDO']);
    expect(filas[0]?.correo).toBe('jquispec@undac.edu.pe');
    expect(filas[0]?.motivo).toContain('a.pdf · fila 2');
    expect(filas[1]?.motivo).toContain('Quispe Cutipa, Juan');
  });

  it('ya existente: la misma persona con el mismo correo en el padron', () => {
    const padron = new Map([
      [
        'rquispem@undac.edu.pe',
        { apellidoPaterno: 'Quispe', apellidoMaterno: 'Mamani', nombres: 'Rosa' },
      ],
    ]);
    const [r] = clasificarFilas([fila({ apellidoPaterno: 'QUISPE' })], padron, 2026);
    expect(r?.clase).toBe('EXISTENTE');
  });

  it('correo repetido contra el padron: el correo ya es de otra persona', () => {
    const padron = new Map([
      [
        'rquispem@undac.edu.pe',
        { apellidoPaterno: 'Quispe', apellidoMaterno: 'Medina', nombres: 'Raul' },
      ],
    ]);
    const [r] = clasificarFilas([fila({})], padron, 2026);
    expect(r).toMatchObject({ clase: 'CORREO_REPETIDO' });
    expect(r?.motivo).toContain('Quispe Medina, Raul');
  });

  it('otro dominio', () => {
    const [r] = clasificarFilas([fila({ correo: 'rosa@gmail.com' })], vacio, 2026);
    expect(r?.clase).toBe('OTRO_DOMINIO');
  });

  it.each([
    [{ nombres: '' }, 'nombres'],
    [{ apellidoPaterno: '' }, 'apellido paterno'],
    [{ anioIngreso: null }, 'año de ingreso'],
    [{ anioIngreso: 2031 }, 'fuera de rango'],
    [{ anioIngreso: 1950 }, 'fuera de rango'],
  ])('incompleta: %o', (cambio, motivo) => {
    const [r] = clasificarFilas([fila(cambio)], vacio, 2026);
    expect(r?.clase).toBe('INCOMPLETA');
    expect(r?.motivo).toContain(motivo);
  });

  it('cuenta las clases', () => {
    const filas = clasificarFilas(
      [fila({}), fila({ correo: 'x@gmail.com' }), fila({ nombres: '' })],
      vacio,
      2026,
    );
    expect(contarClases(filas)).toEqual({
      NUEVA: 1,
      EXISTENTE: 0,
      CORREO_REPETIDO: 0,
      OTRO_DOMINIO: 1,
      INCOMPLETA: 1,
    });
  });
});

describe('esquemas del registro', () => {
  it('la contrasena: al menos 10 caracteres y sin espacios en los bordes', () => {
    expect(contrasenaSchema.safeParse('corta').success).toBe(false);
    expect(contrasenaSchema.safeParse(' con-espacio-al-inicio').success).toBe(false);
    expect(contrasenaSchema.safeParse('una-clave-larga').success).toBe(true);
  });

  it('el perfil: ciclo 1-10, celular peruano opcional, etiquetas sin repetir', () => {
    const base = {
      correo: 'RQUISPEM@undac.edu.pe',
      codigo: '012345',
      password: 'una-clave-larga',
      ciclo: 3,
      telefono: null,
      intereses: ['IA', 'IA', 'Web'],
      tecnologias: [],
    };
    const ok = completarRegistroSchema.parse(base);
    expect(ok.correo).toBe('rquispem@undac.edu.pe');
    expect(ok.intereses).toEqual(['IA', 'Web']);
    expect(completarRegistroSchema.safeParse({ ...base, ciclo: 11 }).success).toBe(false);
    expect(completarRegistroSchema.safeParse({ ...base, telefono: '812345678' }).success).toBe(
      false,
    );
    expect(completarRegistroSchema.safeParse({ ...base, codigo: '12345' }).success).toBe(false);
  });
});
