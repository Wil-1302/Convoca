import { describe, expect, it } from 'vitest';
import {
  limpiarNombreArchivo,
  nombreAscii,
  nombreRfc8187,
  tipoPorContenido,
} from '../src/dominio/archivos.js';
import { cruzarClases, rangoDeDias, type HorarioClase } from '../src/dominio/clases/cruce.js';
import {
  HASH_INICIAL,
  calcularHashFirma,
  verificarCadena,
  type ContenidoFirma,
} from '../src/dominio/solicitudes/firma.js';
import {
  diaSemanaLima,
  fechaLima,
  instanteLima,
  sumarDiasHabiles,
} from '../src/dominio/tiempo-lima.js';

// ---------------------------------------------------------------------------
// Calendario de Lima
// ---------------------------------------------------------------------------

describe('tiempo-lima', () => {
  it('el dia en Lima no es el dia en UTC cerca de la medianoche', () => {
    // 02:00 UTC del martes 15 = 21:00 del lunes 14 en Lima.
    const instante = new Date('2026-12-15T02:00:00Z');
    expect(fechaLima(instante)).toBe('2026-12-14');
    expect(diaSemanaLima(instante)).toBe(1);
  });

  it('instanteLima convierte la hora de pared de Lima a UTC (+5 h)', () => {
    expect(instanteLima('2026-12-14', '08:00').toISOString()).toBe('2026-12-14T13:00:00.000Z');
  });

  it('sumarDiasHabiles salta el fin de semana y conserva la hora', () => {
    const viernes = instanteLima('2026-12-11', '10:00');
    expect(sumarDiasHabiles(viernes, 1)).toEqual(instanteLima('2026-12-14', '10:00'));
    expect(sumarDiasHabiles(viernes, 3)).toEqual(instanteLima('2026-12-16', '10:00'));
    const sabado = instanteLima('2026-12-12', '10:00');
    expect(sumarDiasHabiles(sabado, 1)).toEqual(instanteLima('2026-12-14', '10:00'));
  });
});

// ---------------------------------------------------------------------------
// Cruce de clases
// ---------------------------------------------------------------------------

const docente = { id: 9, nombres: 'Rosa', apellidos: 'Quispe' };
const curso = (id: number, codigo: string) => ({ id, codigo, nombre: `Curso ${codigo}` });

/** Horario de ejemplo de un estudiante (semana del lunes 14 de diciembre de 2026). */
const horario: HorarioClase[] = [
  { curso: curso(1, 'SIS-701'), docente, diaSemana: 1, horaInicio: '08:00', horaFin: '10:00' },
  { curso: curso(1, 'SIS-701'), docente, diaSemana: 3, horaInicio: '08:00', horaFin: '10:00' },
  { curso: curso(2, 'SIS-702'), docente, diaSemana: 2, horaInicio: '14:00', horaFin: '16:00' },
  { curso: curso(3, 'SIS-703'), docente, diaSemana: 5, horaInicio: '07:00', horaFin: '08:00' },
  { curso: curso(3, 'SIS-703'), docente, diaSemana: 5, horaInicio: '16:00', horaFin: '18:00' },
];
const estudiante = [{ participante: 'ana', horarios: horario }];

const clasesEn = (desde: Date, hasta: Date) =>
  cruzarClases(estudiante, { desde, hasta })[0]?.clases.map(
    (c) => `${c.fecha} ${c.horaInicio} ${c.curso.codigo}`,
  );

describe('cruzarClases', () => {
  it('un evento de varios dias toma todas las clases de esos dias', () => {
    // Lunes 14 a miercoles 16, dias completos.
    const { desde, hasta } = rangoDeDias('2026-12-14', '2026-12-16');
    expect(clasesEn(desde, hasta)).toEqual([
      '2026-12-14 08:00 SIS-701',
      '2026-12-15 14:00 SIS-702',
      '2026-12-16 08:00 SIS-701',
    ]);
  });

  it('el fin de semana no suma clases si no hay horario ese dia', () => {
    // Viernes 18 a las 19:00 hasta el lunes 21 a las 07:00: solo sabado y domingo enteros.
    expect(
      clasesEn(instanteLima('2026-12-18', '19:00'), instanteLima('2026-12-21', '07:00')),
    ).toEqual([]);
  });

  it('una clase que se cruza a medias cuenta', () => {
    // El evento empieza el lunes a las 09:00: la clase de 08:00 a 10:00 se pierde a medias.
    expect(
      clasesEn(instanteLima('2026-12-14', '09:00'), instanteLima('2026-12-14', '12:00')),
    ).toEqual(['2026-12-14 08:00 SIS-701']);
  });

  it('una clase que termina justo cuando empieza el evento no cuenta', () => {
    // Viernes: SIS-703 de 07:00 a 08:00; el evento empieza a las 08:00 y acaba a las 16:00,
    // justo cuando empieza la otra clase del viernes: ninguna de las dos cuenta.
    expect(
      clasesEn(instanteLima('2026-12-18', '08:00'), instanteLima('2026-12-18', '16:00')),
    ).toEqual([]);
  });

  it('cada participante recibe sus propias clases, con curso, docente y horas', () => {
    const [ana, beto] = cruzarClases(
      [
        { participante: 'ana', horarios: horario },
        { participante: 'beto', horarios: [] },
      ],
      rangoDeDias('2026-12-15', '2026-12-15'),
    );
    expect(ana?.clases).toEqual([
      {
        curso: curso(2, 'SIS-702'),
        docente,
        fecha: '2026-12-15',
        horaInicio: '14:00',
        horaFin: '16:00',
      },
    ]);
    expect(beto).toEqual({ participante: 'beto', clases: [] });
  });

  it('un rango vacio o invertido no afecta nada', () => {
    const t = instanteLima('2026-12-14', '09:00');
    expect(clasesEn(t, t)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Firma encadenada
// ---------------------------------------------------------------------------

describe('firma encadenada', () => {
  const base: ContenidoFirma = {
    solicitudId: 1,
    paso: 1,
    aprobadorId: 7,
    decision: 'APROBADA',
    comentario: null,
    firmadaEn: new Date('2026-12-14T15:00:00Z'),
  };

  function cadena(contenidos: ContenidoFirma[]) {
    let anterior: string | null = null;
    return contenidos.map((c) => {
      const hashFirma = calcularHashFirma(anterior, c);
      anterior = hashFirma;
      return { ...c, hashFirma };
    });
  }

  it('la primera fila encadena contra el hash inicial', () => {
    expect(calcularHashFirma(null, base)).toBe(calcularHashFirma(HASH_INICIAL, base));
    expect(calcularHashFirma(null, base)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('el hash depende del anterior: la misma decision en otra posicion firma distinto', () => {
    expect(calcularHashFirma('a'.repeat(64), base)).not.toBe(calcularHashFirma(null, base));
  });

  it('los campos observados y el monto entran al hash solo si los hay', () => {
    // Una firma sin ellos firma igual que antes de que existieran.
    const sinNada = calcularHashFirma(null, base);
    expect(calcularHashFirma(null, { ...base, camposObservados: [], montoAprobado: null })).toBe(
      sinNada,
    );
    const observada = { ...base, decision: 'OBSERVADA' as const, comentario: 'Falta la carta' };
    const conCampos = calcularHashFirma(null, { ...observada, camposObservados: ['carta'] });
    expect(conCampos).not.toBe(calcularHashFirma(null, observada));
    expect(calcularHashFirma(null, { ...observada, camposObservados: ['otra'] })).not.toBe(
      conCampos,
    );
    // El monto se firma con dos decimales: "800" y el Decimal 800.00 firman igual.
    const conMonto = calcularHashFirma(null, { ...base, montoAprobado: '800' });
    expect(calcularHashFirma(null, { ...base, montoAprobado: { toFixed: () => '800.00' } })).toBe(
      conMonto,
    );
    expect(calcularHashFirma(null, { ...base, montoAprobado: '799.99' })).not.toBe(conMonto);
  });

  it('verificarCadena detecta una fila alterada y todo lo que sigue queda roto', () => {
    const filas = cadena([
      base,
      { ...base, paso: 2, aprobadorId: 8, decision: 'OBSERVADA', comentario: 'Falta la carta' },
      { ...base, paso: 2, aprobadorId: null, decision: 'OMITIDA', comentario: 'Vencio' },
    ]);
    expect(verificarCadena(filas)).toBeNull();

    const alterada = filas.map((f, i) => (i === 1 ? { ...f, comentario: 'Todo bien' } : f));
    expect(verificarCadena(alterada)).toBe(1);

    const sinUna = [filas[0], filas[2]].filter((f) => f !== undefined);
    expect(verificarCadena(sinUna)).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Adjuntos
// ---------------------------------------------------------------------------

describe('archivos', () => {
  const bytes = (hex: string) => Buffer.from(hex, 'hex');

  it('reconoce PDF, PNG y JPG por sus primeros bytes', () => {
    expect(tipoPorContenido(Buffer.from('%PDF-1.7\n'))).toBe('application/pdf');
    expect(tipoPorContenido(bytes('89504e470d0a1a0a00'))).toBe('image/png');
    expect(tipoPorContenido(bytes('ffd8ffe0'))).toBe('image/jpeg');
  });

  it('rechaza lo demas, tambien una firma corrida o cortada', () => {
    expect(tipoPorContenido(Buffer.from(''))).toBeNull();
    expect(tipoPorContenido(Buffer.from('%PDF'))).toBeNull(); // le falta el guion
    expect(tipoPorContenido(bytes('4d5a9000'))).toBeNull(); // ejecutable
    expect(tipoPorContenido(Buffer.from('GIF89a'))).toBeNull();
  });

  it('acepta un PDF con %PDF- dentro de los primeros 1024 bytes, como Acrobat', () => {
    expect(tipoPorContenido(Buffer.from(' %PDF-1.7'))).toBe('application/pdf');
    const relleno = (n: number) => Buffer.alloc(n, 0x00);
    // Cabecera completa justo al final del primer KB (bytes 1019 a 1023).
    const alBorde = Buffer.concat([relleno(1019), Buffer.from('%PDF-1.7\n')]);
    expect(tipoPorContenido(alBorde)).toBe('application/pdf');
    // Un byte mas alla ya no: el guion cae en el byte 1024.
    const fuera = Buffer.concat([relleno(1020), Buffer.from('%PDF-1.7\n')]);
    expect(tipoPorContenido(fuera)).toBeNull();
    // PNG y JPG siguen exigiendo la firma al principio.
    expect(tipoPorContenido(Buffer.concat([relleno(1), bytes('89504e470d0a1a0a')]))).toBeNull();
    expect(tipoPorContenido(Buffer.concat([relleno(1), bytes('ffd8ffe0')]))).toBeNull();
  });

  it('limpia el nombre: NFC, sin carpetas ni controles, espacios juntos', () => {
    expect(limpiarNombreArchivo('Constancia de inscripción - Ñahui.pdf')).toBe(
      'Constancia de inscripción - Ñahui.pdf',
    );
    expect(limpiarNombreArchivo('Ñahui.pdf'.normalize('NFD'))).toBe('Ñahui.pdf');
    expect(limpiarNombreArchivo('C:\\Users\\ana\\cv.pdf')).toBe('cv.pdf');
    expect(limpiarNombreArchivo('../a\r\nb.pdf')).toBe('ab.pdf');
    expect(limpiarNombreArchivo('  dos   espacios .pdf ')).toBe('dos espacios .pdf');
    expect(limpiarNombreArchivo('carpeta/')).toBe('');
  });

  it('arma los dos nombres de Content-Disposition', () => {
    const nombre = "Constancia de inscripción - Ñahui (O'Higgins).pdf";
    expect(nombreAscii(nombre)).toBe("Constancia de inscripcion - Nahui (O'Higgins).pdf");
    expect(nombreAscii('a"b\\c€.pdf')).toBe('a_b_c_.pdf');
    expect(nombreRfc8187(nombre)).toBe(
      'Constancia%20de%20inscripci%C3%B3n%20-%20%C3%91ahui%20%28O%27Higgins%29.pdf',
    );
    expect(decodeURIComponent(nombreRfc8187(nombre))).toBe(nombre);
  });
});
