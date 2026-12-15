import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { LIMITES_PADRON } from '@convoca/compartido';
import { AppError } from '../src/lib/app-error.js';
import { leerArchivoPadron, plantillaPadronXlsx } from '../src/lib/lectores-padron.js';
import { pdfCuadroDeMerito } from './pdf-merito.js';

// Todos los nombres son inventados.

async function rechazo(promesa: Promise<unknown>): Promise<AppError> {
  const error = await promesa.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppError);
  return error as AppError;
}

describe('PDF de cuadro de merito de e-UNDAC', () => {
  it('lee apellidos, nombres y el año de ingreso; descarta codigo, creditos y promedio', async () => {
    const pdf = pdfCuadroDeMerito([
      { codigo: '2304403040', nombre: 'QUISPE MAMANI, Rosa Elena' },
      { codigo: '2104401234', nombre: 'DE LA CRUZ ÑAUPARI, Iñigo' },
      { codigo: '2404409999', nombre: 'ROJAS DEL VALLE , Marco Antonio' },
    ]);
    const filas = await leerArchivoPadron(pdf, 'Merito-99Z Primer Semestre.pdf');
    expect(filas).toEqual([
      {
        origen: 'Merito-99Z Primer Semestre.pdf · fila 1',
        apellidoPaterno: 'Quispe',
        apellidoMaterno: 'Mamani',
        nombres: 'Rosa Elena',
        correo: null,
        anioIngreso: 2023,
        tipo: 'ESTUDIANTE',
      },
      {
        origen: 'Merito-99Z Primer Semestre.pdf · fila 2',
        apellidoPaterno: 'De la Cruz',
        apellidoMaterno: 'Ñaupari',
        nombres: 'Iñigo',
        correo: null,
        anioIngreso: 2021,
        tipo: 'ESTUDIANTE',
      },
      {
        origen: 'Merito-99Z Primer Semestre.pdf · fila 3',
        apellidoPaterno: 'Rojas',
        apellidoMaterno: 'Del Valle',
        nombres: 'Marco Antonio',
        correo: null,
        anioIngreso: 2024,
        tipo: 'ESTUDIANTE',
      },
    ]);
    // Nada del codigo ni de las notas sale del lector.
    expect(JSON.stringify(filas)).not.toMatch(/2304403040|14\.25/);
  });

  it('lee varias paginas', async () => {
    const alumnos = Array.from({ length: 100 }, (_, i) => ({
      codigo: `23044${String(i).padStart(5, '0')}`,
      nombre: `APELLIDO${String.fromCharCode(65 + (i % 26))} PRUEBA, Nombre${i}`,
    }));
    const filas = await leerArchivoPadron(pdfCuadroDeMerito(alumnos), 'largo.pdf');
    expect(filas).toHaveLength(100);
    expect(filas.at(-1)?.nombres).toBe('Nombre99');
  });

  it('rechaza un PDF que no es un cuadro de merito', async () => {
    const pdf = pdfCuadroDeMerito([{ codigo: '2304403040', nombre: 'QUISPE MAMANI, Rosa' }], {
      titulo: 'CONSTANCIA DE MATRICULA',
    });
    const error = await rechazo(leerArchivoPadron(pdf, 'constancia.pdf'));
    expect(error.codigo).toBe('ARCHIVO_INVALIDO');
    expect(error.message).toContain('no es un cuadro de mérito');
  });

  it('rechaza un PDF roto', async () => {
    const error = await rechazo(
      leerArchivoPadron(Buffer.from('%PDF-1.4\nesto no es un pdf'), 'roto.pdf'),
    );
    expect(error.codigo).toBe('ARCHIVO_INVALIDO');
  });
});

async function excel(filas: (string | number | null)[][]): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Padrón');
  filas.forEach((f) => hoja.addRow(f));
  libro.addWorksheet('Otra').addRow(['esta hoja no se lee']);
  return Buffer.from(await libro.xlsx.writeBuffer());
}

const CABECERA = [
  'Apellido paterno',
  'Apellido materno',
  'Nombres',
  'Correo institucional',
  'Año de ingreso',
];

describe('Excel (.xlsx)', () => {
  it('lee la primera hoja con las columnas de la plantilla, en cualquier orden', async () => {
    const datos = await excel([
      ['Año de ingreso', 'Nombres', 'Apellido paterno', 'Apellido materno', 'Correo institucional'],
      [2022, 'Rosa', 'Quispe', 'Mamani', 'RQUISPEM@undac.edu.pe'],
      [null, null, null, null, null],
      [2020, 'Ana', 'Paucar', null, null],
    ]);
    const filas = await leerArchivoPadron(datos, 'padron.xlsx');
    expect(filas).toEqual([
      {
        origen: 'padron.xlsx · fila 2',
        apellidoPaterno: 'Quispe',
        apellidoMaterno: 'Mamani',
        nombres: 'Rosa',
        correo: 'rquispem@undac.edu.pe',
        anioIngreso: 2022,
        tipo: 'ESTUDIANTE',
      },
      {
        origen: 'padron.xlsx · fila 4',
        apellidoPaterno: 'Paucar',
        apellidoMaterno: null,
        nombres: 'Ana',
        correo: null,
        anioIngreso: 2020,
        tipo: 'ESTUDIANTE',
      },
    ]);
  });

  it('la plantilla descargable se puede volver a leer', async () => {
    const plantilla = await plantillaPadronXlsx();
    // Vacia: se abre bien pero no trae estudiantes.
    const error = await rechazo(leerArchivoPadron(plantilla, 'plantilla-padron.xlsx'));
    expect(error.message).toContain('no tiene estudiantes');
  });

  it('rechaza un Excel sin las columnas de la plantilla', async () => {
    const datos = await excel([
      ['Codigo', 'Alumno'],
      ['2304403040', 'Quispe Mamani, Rosa'],
    ]);
    const error = await rechazo(leerArchivoPadron(datos, 'otro.xlsx'));
    expect(error.message).toContain('no tiene las columnas de la plantilla');
  });

  it(`rechaza mas de ${LIMITES_PADRON.filasPorArchivo} filas`, async () => {
    const filas = Array.from({ length: LIMITES_PADRON.filasPorArchivo + 1 }, (_, i) => [
      'Quispe',
      'Mamani',
      `Nombre${i}`,
      null,
      2023,
    ]);
    const error = await rechazo(
      leerArchivoPadron(await excel([CABECERA, ...filas]), 'enorme.xlsx'),
    );
    expect(error.message).toContain('divídelo en varios archivos');
  });
});

describe('CSV', () => {
  it('con punto y coma (Excel en español), BOM, comillas y CRLF', async () => {
    const csv =
      '﻿Apellido paterno;Apellido materno;Nombres;Correo institucional;Año de ingreso\r\n' +
      'Quispe;Mamani;"Rosa; Elena";;2023\r\n' +
      '"De la Cruz";Soto;"Lucia ""Lu""";lcruz@undac.edu.pe;2021\r\n';
    const filas = await leerArchivoPadron(Buffer.from(csv, 'utf8'), 'padron.csv');
    expect(filas.map((f) => [f.apellidoPaterno, f.nombres, f.correo, f.anioIngreso])).toEqual([
      ['Quispe', 'Rosa; Elena', null, 2023],
      ['De la Cruz', 'Lucia "Lu"', 'lcruz@undac.edu.pe', 2021],
    ]);
  });

  it('con coma y un año invalido (queda vacio para la vista previa)', async () => {
    const csv = 'apellido paterno,apellido materno,nombres,anio de ingreso\nPaucar,,Ana,23\n';
    const [fila] = await leerArchivoPadron(Buffer.from(csv), 'p.csv');
    expect(fila).toMatchObject({
      apellidoPaterno: 'Paucar',
      apellidoMaterno: null,
      anioIngreso: null,
    });
  });
});

describe('archivos que no corresponden', () => {
  it('rechaza otro formato aunque se llame .csv o .pdf', async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect((await rechazo(leerArchivoPadron(png, 'foto.pdf'))).codigo).toBe('ARCHIVO_INVALIDO');
    expect((await rechazo(leerArchivoPadron(png, 'foto.csv'))).codigo).toBe('ARCHIVO_INVALIDO');
    // Texto sin extension .csv tampoco.
    const txt = Buffer.from('Apellido paterno,Nombres,Año de ingreso\nQuispe,Rosa,2023\n');
    expect((await rechazo(leerArchivoPadron(txt, 'lista.txt'))).codigo).toBe('ARCHIVO_INVALIDO');
  });

  it('rechaza un archivo vacio o de mas de 5 MB', async () => {
    expect((await rechazo(leerArchivoPadron(Buffer.alloc(0), 'vacio.csv'))).message).toContain(
      'vacío',
    );
    const grande = Buffer.alloc(LIMITES_PADRON.bytes + 1, 0x41);
    expect((await rechazo(leerArchivoPadron(grande, 'grande.csv'))).message).toContain('5 MB');
  });
});
