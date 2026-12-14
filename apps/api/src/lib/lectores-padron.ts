/**
 * Lectores de archivos del padron: el PDF de cuadro de merito de e-UNDAC, .xlsx y .csv.
 *
 * Solo leen, en memoria: los archivos nunca se guardan. Del PDF salen apellidos, nombres y el
 * año de ingreso (de los dos primeros digitos del codigo); el codigo, los creditos, el
 * promedio y el semestre se descartan aqui mismo y no salen de esta funcion ni a un log.
 */
import ExcelJS from 'exceljs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  LIMITES_PADRON,
  anioDeCodigo,
  limpiarEspacios,
  parteDeCorreo,
  separarApellidos,
  type FilaPadron,
  type TipoPadron,
} from '@convoca/compartido';
import { AppError } from './app-error.js';

export type FormatoPadron = 'pdf' | 'xlsx' | 'csv';

const archivoInvalido = (mensaje: string): AppError =>
  new AppError(422, 'ARCHIVO_INVALIDO', mensaje);

const demasiadasFilas = (nombre: string): AppError =>
  archivoInvalido(
    `${nombre} tiene más de ${LIMITES_PADRON.filasPorArchivo} filas: divídelo en varios archivos.`,
  );

/** El formato por la firma del contenido (no por la extension, que el usuario puede cambiar). */
export function detectarFormato(datos: Buffer, nombre: string): FormatoPadron {
  if (datos.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  // .xlsx es un ZIP (PK\x03\x04).
  if (datos[0] === 0x50 && datos[1] === 0x4b && datos[2] === 0x03 && datos[3] === 0x04) {
    return 'xlsx';
  }
  // CSV: texto UTF-8 sin bytes nulos.
  const muestra = datos.subarray(0, 4096);
  if (/\.csv$/i.test(nombre) && !muestra.includes(0)) return 'csv';
  throw archivoInvalido(`${nombre} no es un PDF de cuadro de mérito, un Excel (.xlsx) ni un CSV.`);
}

/**
 * `tipo`: de quienes es el archivo. Un cuadro de merito (PDF) solo trae estudiantes; los
 * docentes van en la plantilla (Excel o CSV), sin la columna del año de ingreso.
 */
export async function leerArchivoPadron(
  datos: Buffer,
  nombre: string,
  tipo: TipoPadron = 'ESTUDIANTE',
): Promise<FilaPadron[]> {
  if (datos.length === 0) throw archivoInvalido(`${nombre} está vacío.`);
  if (datos.length > LIMITES_PADRON.bytes) {
    throw archivoInvalido(`${nombre} pasa de ${LIMITES_PADRON.bytes / 1024 / 1024} MB.`);
  }
  const formato = detectarFormato(datos, nombre);
  if (formato === 'pdf' && tipo === 'DOCENTE') {
    throw archivoInvalido(
      `${nombre}: un cuadro de mérito solo trae estudiantes. Los docentes van en la plantilla (Excel o CSV).`,
    );
  }
  const filas =
    formato === 'pdf'
      ? await leerPdfMerito(datos, nombre)
      : formato === 'xlsx'
        ? await leerExcel(datos, nombre, tipo)
        : leerCsv(datos.toString('utf8'), nombre, tipo);
  if (filas.length === 0) {
    throw archivoInvalido(`${nombre} no tiene ${tipo === 'DOCENTE' ? 'docentes' : 'estudiantes'}.`);
  }
  return filas;
}

// ---------------------------------------------------------------------------
// PDF: cuadro de merito de e-UNDAC
// ---------------------------------------------------------------------------

/**
 * Cada fila del cuadro es una linea con: puesto, codigo de 10 digitos, "APELLIDOS, Nombres",
 * creditos y promedio. Se reconoce la fila por el codigo; el nombre es el texto entre el
 * codigo y los creditos. Una pagina sin el titulo "CUADRO DE MERITO" no es de este formato.
 */
async function leerPdfMerito(datos: Buffer, nombre: string): Promise<FilaPadron[]> {
  const tarea = getDocument({
    data: new Uint8Array(datos),
    disableFontFace: true,
    useSystemFonts: false,
    stopAtErrors: true,
    verbosity: 0,
  });
  let documento;
  try {
    documento = await tarea.promise;
  } catch {
    await tarea.destroy();
    throw archivoInvalido(`${nombre} no se pudo abrir como PDF.`);
  }

  const filas: FilaPadron[] = [];
  let esCuadro = false;
  try {
    if (documento.numPages > 100) throw archivoInvalido(`${nombre} tiene demasiadas páginas.`);
    for (let numero = 1; numero <= documento.numPages; numero += 1) {
      const pagina = await documento.getPage(numero);
      const contenido = await pagina.getTextContent();
      const lineas = new Map<number, { x: number; texto: string }[]>();
      for (const item of contenido.items) {
        if (!('str' in item)) continue;
        const texto = item.str.trim();
        if (!texto) continue;
        const [, , , , x = 0, y = 0] = item.transform as number[];
        const clave = Math.round(y);
        const linea = lineas.get(clave) ?? [];
        linea.push({ x, texto });
        lineas.set(clave, linea);
      }
      for (const linea of lineas.values()) {
        linea.sort((a, b) => a.x - b.x);
        const unida = linea.map((c) => c.texto).join(' ');
        if (/CUADRO DE M[EÉ]RITO/i.test(unida)) esCuadro = true;

        const posCodigo = linea.findIndex((c) => /^\d{10}$/.test(c.texto));
        if (posCodigo < 0) continue;
        const codigo = linea[posCodigo]?.texto ?? '';
        // El nombre: lo que esta despues del codigo hasta el primer numero (creditos).
        const partes: string[] = [];
        for (const celda of linea.slice(posCodigo + 1)) {
          if (/^[\d.,]+$/.test(celda.texto)) break;
          partes.push(celda.texto);
        }
        const completo = limpiarEspacios(partes.join(' '));
        const coma = completo.indexOf(',');
        const apellidos = coma >= 0 ? completo.slice(0, coma) : completo;
        const nombres = coma >= 0 ? completo.slice(coma + 1) : '';
        filas.push({
          origen: `${nombre} · fila ${filas.length + 1}`,
          ...separarApellidos(apellidos),
          nombres: limpiarEspacios(nombres),
          correo: null,
          anioIngreso: anioDeCodigo(codigo),
          tipo: 'ESTUDIANTE',
        });
        if (filas.length > LIMITES_PADRON.filasPorArchivo) throw demasiadasFilas(nombre);
      }
    }
  } finally {
    await tarea.destroy();
  }
  if (!esCuadro) {
    throw archivoInvalido(`${nombre} no es un cuadro de mérito de e-UNDAC.`);
  }
  return filas;
}

// ---------------------------------------------------------------------------
// Excel y CSV: primera hoja con las columnas de la plantilla
// ---------------------------------------------------------------------------

export const COLUMNAS_PLANTILLA = [
  'Apellido paterno',
  'Apellido materno',
  'Nombres',
  'Correo institucional',
  'Año de ingreso',
] as const;

type Campo = 'apellidoPaterno' | 'apellidoMaterno' | 'nombres' | 'correo' | 'anioIngreso';
const CAMPOS: Record<string, Campo> = {
  apellidopaterno: 'apellidoPaterno',
  apellidomaterno: 'apellidoMaterno',
  nombres: 'nombres',
  correoinstitucional: 'correo',
  correo: 'correo',
  anodeingreso: 'anioIngreso',
  anoingreso: 'anioIngreso',
  aniodeingreso: 'anioIngreso',
  anioingreso: 'anioIngreso',
};

/** `numeros`: el numero real de cada fila de la tabla (Excel se salta las filas vacias). */
function filasDeTabla(
  tabla: string[][],
  nombre: string,
  tipo: TipoPadron,
  numeros?: number[],
): FilaPadron[] {
  const [cabecera = [], ...resto] = tabla;
  const indices = new Map<Campo, number>();
  cabecera.forEach((titulo, i) => {
    const campo = CAMPOS[parteDeCorreo(titulo)];
    if (campo && !indices.has(campo)) indices.set(campo, i);
  });
  // Un docente no tiene año de ingreso: su archivo puede no traer esa columna.
  const obligatorias: Campo[] =
    tipo === 'DOCENTE'
      ? ['apellidoPaterno', 'nombres']
      : ['apellidoPaterno', 'nombres', 'anioIngreso'];
  const faltan = obligatorias.filter((c) => !indices.has(c));
  if (faltan.length > 0) {
    throw archivoInvalido(
      `${nombre} no tiene las columnas de la plantilla (${COLUMNAS_PLANTILLA.join(', ')}).`,
    );
  }
  const celda = (fila: string[], campo: Campo): string => {
    const i = indices.get(campo);
    return i === undefined ? '' : limpiarEspacios(fila[i] ?? '');
  };

  const filas: FilaPadron[] = [];
  resto.forEach((fila, i) => {
    if (fila.every((c) => !c.trim())) return;
    if (filas.length >= LIMITES_PADRON.filasPorArchivo) throw demasiadasFilas(nombre);
    const anio = celda(fila, 'anioIngreso');
    filas.push({
      origen: `${nombre} · fila ${numeros?.[i + 1] ?? i + 2}`,
      apellidoPaterno: celda(fila, 'apellidoPaterno'),
      apellidoMaterno: celda(fila, 'apellidoMaterno') || null,
      nombres: celda(fila, 'nombres'),
      correo: celda(fila, 'correo').toLowerCase() || null,
      anioIngreso: tipo === 'ESTUDIANTE' && /^\d{4}$/.test(anio) ? Number(anio) : null,
      tipo,
    });
  });
  return filas;
}

function textoDeCelda(valor: ExcelJS.CellValue): string {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'string' || typeof valor === 'number' || typeof valor === 'boolean') {
    return String(valor);
  }
  if (valor instanceof Date) return String(valor.getUTCFullYear());
  if ('text' in valor && typeof valor.text === 'string') return valor.text; // hipervinculo
  if ('richText' in valor) return valor.richText.map((t) => t.text).join('');
  if ('result' in valor) return textoDeCelda(valor.result);
  return '';
}

async function leerExcel(
  datos: Buffer,
  nombre: string,
  tipo: TipoPadron = 'ESTUDIANTE',
): Promise<FilaPadron[]> {
  const libro = new ExcelJS.Workbook();
  try {
    await libro.xlsx.load(datos as unknown as ArrayBuffer);
  } catch {
    throw archivoInvalido(`${nombre} no se pudo abrir como Excel (.xlsx).`);
  }
  const hoja = libro.worksheets[0];
  if (!hoja) throw archivoInvalido(`${nombre} no tiene hojas.`);
  if (hoja.rowCount > LIMITES_PADRON.filasPorArchivo + 1) throw demasiadasFilas(nombre);
  const tabla: string[][] = [];
  const numeros: number[] = [];
  hoja.eachRow({ includeEmpty: false }, (fila, numero) => {
    numeros.push(numero);
    const valores: string[] = [];
    for (let c = 1; c <= Math.min(fila.cellCount, 20); c += 1) {
      valores.push(textoDeCelda(fila.getCell(c).value));
    }
    tabla.push(valores);
  });
  return filasDeTabla(tabla, nombre, tipo, numeros);
}

/** CSV con coma o punto y coma (Excel en español usa ;), comillas dobles y BOM opcional. */
export function leerCsv(
  texto: string,
  nombre: string,
  tipo: TipoPadron = 'ESTUDIANTE',
): FilaPadron[] {
  const limpio = texto.replace(/^\uFEFF/, '');
  const primera = limpio.split(/\r?\n/, 1)[0] ?? '';
  const separador =
    (primera.match(/;/g)?.length ?? 0) > (primera.match(/,/g)?.length ?? 0) ? ';' : ',';
  const tabla: string[][] = [];
  let fila: string[] = [];
  let campo = '';
  let entreComillas = false;
  for (let i = 0; i < limpio.length; i += 1) {
    const c = limpio.charAt(i);
    if (entreComillas) {
      if (c === '"' && limpio[i + 1] === '"') {
        campo += '"';
        i += 1;
      } else if (c === '"') entreComillas = false;
      else campo += c;
    } else if (c === '"') entreComillas = true;
    else if (c === separador) {
      fila.push(campo);
      campo = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && limpio[i + 1] === '\n') i += 1;
      fila.push(campo);
      tabla.push(fila);
      fila = [];
      campo = '';
      if (tabla.length > LIMITES_PADRON.filasPorArchivo + 1) throw demasiadasFilas(nombre);
    } else campo += c;
  }
  if (campo || fila.length) {
    fila.push(campo);
    tabla.push(fila);
  }
  return filasDeTabla(tabla, nombre, tipo);
}

/** La plantilla vacia para descargar. */
export async function plantillaPadronXlsx(): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'Convoca';
  const hoja = libro.addWorksheet('Padrón');
  hoja.columns = COLUMNAS_PLANTILLA.map((titulo) => ({
    header: titulo,
    width: titulo === 'Correo institucional' ? 32 : 22,
  }));
  hoja.getRow(1).font = { bold: true };
  hoja.views = [{ state: 'frozen', ySplit: 1 }];
  const nota = libro.addWorksheet('Instrucciones');
  [
    'Llena la primera hoja: una fila por estudiante, sin cambiar los títulos.',
    'Correo institucional: si lo dejas vacío, se genera con la regla de la UNDAC',
    '(inicial del primer nombre + apellido paterno + inicial del materno + @undac.edu.pe).',
    'Año de ingreso: cuatro dígitos, por ejemplo 2023.',
  ].forEach((linea) => nota.addRow([linea]));
  nota.getColumn(1).width = 90;
  return Buffer.from(await libro.xlsx.writeBuffer());
}
