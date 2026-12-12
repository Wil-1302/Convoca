/**
 * PDF de prueba con la misma forma que el cuadro de merito de e-UNDAC: encabezado de la
 * universidad, el titulo "CUADRO DE MÉRITO", la cabecera de columnas y una linea por
 * estudiante con puesto, codigo de 10 digitos, "APELLIDOS, Nombres", creditos y promedio,
 * cada columna como un texto aparte en la misma altura. Solo nombres inventados.
 *
 * Se arma a mano (objetos, flujo de contenido y xref) para no depender de una libreria que
 * escriba PDF. Fuente Helvetica con WinAnsi: las tildes y la ñ van en latin1.
 */

export interface AlumnoDelCuadro {
  codigo: string;
  /** "APELLIDOS, Nombres", como lo imprime e-UNDAC. */
  nombre: string;
}

const FILAS_POR_PAGINA = 45;

const texto = (s: string): string => s.replace(/[\\()]/g, (c) => `\\${c}`);
const en = (x: number, y: number, tam: number, s: string): string =>
  `BT /F1 ${tam} Tf 1 0 0 1 ${x} ${y} Tm (${texto(s)}) Tj ET`;

function pagina(alumnos: AlumnoDelCuadro[], desde: number, titulo: string, primera: boolean) {
  const lineas: string[] = [];
  if (primera) {
    lineas.push(
      en(136, 799, 12, 'UNIVERSIDAD NACIONAL DANIEL ALCIDES CARRION'),
      en(234, 787, 10, 'FACULTAD DE INGENIERIA'),
      en(149, 777, 8, 'ESCUELA DE FORMACION PROFESIONAL DE INGENIERIA DE SISTEMAS'),
      en(479, 745, 9, 'Nº'),
      en(493, 745, 9, '01 - 00000000'),
      en(43, 719, 9, 'Periodo:'),
      en(84, 719, 9, '99Z'),
      en(190, 692, 11, titulo),
    );
  }
  const cabecera = primera ? 660 : 790;
  lineas.push(
    en(51, cabecera, 8, '#'),
    en(88, cabecera, 8, 'Codigo'),
    en(228, cabecera, 8, 'Apellidos y Nombres'),
    en(405, cabecera, 8, 'Cred. Aprobados'),
    en(492, cabecera, 8, 'Promedio'),
  );
  alumnos.forEach((a, i) => {
    const y = cabecera - 14 * (i + 1);
    lineas.push(
      en(52, y, 8, String(desde + i + 1)),
      en(79, y, 8, a.codigo),
      en(142, y, 8, a.nombre),
      en(435, y, 8, '20'),
      en(504, y, 8, '14.25'),
    );
  });
  return lineas.join('\n');
}

export function pdfCuadroDeMerito(
  alumnos: AlumnoDelCuadro[],
  { titulo = 'CUADRO DE MÉRITO PRIMER SEMESTRE' }: { titulo?: string } = {},
): Buffer {
  const paginas: string[] = [];
  for (let i = 0; i === 0 || i < alumnos.length; i += FILAS_POR_PAGINA) {
    paginas.push(pagina(alumnos.slice(i, i + FILAS_POR_PAGINA), i, titulo, i === 0));
  }

  // 1 catalogo, 2 paginas, 3 fuente; luego cada pagina (n) y su contenido (n + 1).
  const objetos: string[] = [];
  const kids = paginas.map((_, i) => `${4 + 2 * i} 0 R`).join(' ');
  objetos.push('<< /Type /Catalog /Pages 2 0 R >>');
  objetos.push(`<< /Type /Pages /Kids [${kids}] /Count ${paginas.length} >>`);
  objetos.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  paginas.forEach((contenido, i) => {
    objetos.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + 2 * i} 0 R >>`,
    );
    const bytes = Buffer.byteLength(contenido, 'latin1');
    objetos.push(`<< /Length ${bytes} >>\nstream\n${contenido}\nendstream`);
  });

  let salida = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const offsets: number[] = [];
  objetos.forEach((cuerpo, i) => {
    offsets.push(Buffer.byteLength(salida, 'latin1'));
    salida += `${i + 1} 0 obj\n${cuerpo}\nendobj\n`;
  });
  const inicioXref = Buffer.byteLength(salida, 'latin1');
  salida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  salida += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  salida += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;
  return Buffer.from(salida, 'latin1');
}
