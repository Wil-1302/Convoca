/**
 * Padron de la EFPISC (estudiantes y docentes): la regla del correo institucional, la forma de los
 * nombres, la clasificacion de las filas de una importacion y los contratos de la API.
 * Todo puro: lo usan la API (importador), la web (vista previa editable) y los tests.
 */
import { z } from 'zod';
import { TipoPadron, type EstadoPadron } from './enums.js';

export const DOMINIO_INSTITUCIONAL = 'undac.edu.pe';

/** Palabras que se pegan al apellido que sigue: "De la Cruz", "Del Valle", "San Martin". */
const PARTICULAS = new Set([
  'de',
  'del',
  'la',
  'las',
  'los',
  'san',
  'santa',
  'da',
  'di',
  'van',
  'von',
]);

const sinTildes = (texto: string): string =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .normalize('NFC');

/** Espacios simples y sin bordes. */
export const limpiarEspacios = (texto: string): string => texto.replace(/\s+/g, ' ').trim();

/** Minusculas, sin tildes, la ñ como n y solo letras: la forma de una parte del correo. */
export function parteDeCorreo(texto: string): string {
  return sinTildes(texto)
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

/**
 * Nombre propio: cada palabra con mayuscula inicial y las particulas en minuscula salvo al
 * principio. "DE LA CRUZ" -> "De la Cruz"; "brayan  RIVALDO" -> "Brayan Rivaldo".
 */
export function nombrePropio(texto: string): string {
  return limpiarEspacios(texto)
    .toLocaleLowerCase('es')
    .split(' ')
    .filter(Boolean)
    .map((palabra, i) =>
      i > 0 && PARTICULAS.has(sinTildes(palabra))
        ? palabra
        : palabra.replace(
            /(^|[-'])(\p{L})/gu,
            (_t, borde: string, letra: string) => `${borde}${letra.toLocaleUpperCase('es')}`,
          ),
    )
    .join(' ');
}

/** Los apellidos de una fila del padron, como los lleva una cuenta: "Paterno Materno". */
export const apellidosDelPadron = (fila: {
  apellidoPaterno: string;
  apellidoMaterno: string | null;
}): string => [fila.apellidoPaterno, fila.apellidoMaterno].filter(Boolean).join(' ');

/**
 * Separa "PATERNO MATERNO" en sus dos apellidos, respetando los compuestos: las particulas
 * se unen a la palabra que sigue. "DE LA CRUZ QUISPE" -> De la Cruz / Quispe.
 */
export function separarApellidos(apellidos: string): {
  apellidoPaterno: string;
  apellidoMaterno: string | null;
} {
  const palabras = limpiarEspacios(apellidos).split(' ').filter(Boolean);
  const grupos: string[][] = [];
  let actual: string[] = [];
  for (const palabra of palabras) {
    actual.push(palabra);
    if (!PARTICULAS.has(sinTildes(palabra).toLowerCase())) {
      grupos.push(actual);
      actual = [];
    }
  }
  if (actual.length) grupos.push(actual); // particulas sueltas al final
  const [paterno = [], ...resto] = grupos;
  const materno = resto.flat().join(' ');
  return {
    apellidoPaterno: nombrePropio(paterno.join(' ')),
    apellidoMaterno: materno ? nombrePropio(materno) : null,
  };
}

/** Un apellido de varias palabras ("De la Cruz", "Del Valle"). */
export const esApellidoCompuesto = (apellido: string | null): boolean =>
  apellido !== null && limpiarEspacios(apellido).includes(' ');

/**
 * Regla de la UNDAC: inicial del primer nombre + apellido paterno + inicial del apellido
 * materno, en minusculas, sin tildes, la ñ como n y sin espacios.
 * Iván / Ñaupari / Ríos -> inauparir@undac.edu.pe (nombres inventados)
 */
export function correoInstitucional(persona: {
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
}): string {
  const inicialNombre = parteDeCorreo(limpiarEspacios(persona.nombres).split(' ')[0] ?? '').charAt(
    0,
  );
  const paterno = parteDeCorreo(persona.apellidoPaterno);
  const inicialMaterno = parteDeCorreo(persona.apellidoMaterno ?? '').charAt(0);
  return `${inicialNombre}${paterno}${inicialMaterno}@${DOMINIO_INSTITUCIONAL}`;
}

/** Año de ingreso desde el codigo de alumno: sus dos primeros digitos (2304403040 -> 2023). */
export function anioDeCodigo(codigo: string): number | null {
  const limpio = codigo.trim();
  if (!/^\d{10}$/.test(limpio)) return null;
  const dos = Number(limpio.slice(0, 2));
  return dos >= 60 ? 1900 + dos : 2000 + dos;
}

export const esCorreoInstitucional = (correo: string): boolean =>
  correo.trim().toLowerCase().endsWith(`@${DOMINIO_INSTITUCIONAL}`);

// ---------------------------------------------------------------------------
// Importacion: filas, clasificacion y vista previa
// ---------------------------------------------------------------------------

export const LIMITES_PADRON = {
  /** Por archivo. */
  bytes: 5 * 1024 * 1024,
  filasPorArchivo: 2000,
  /** Entre todos los archivos de una importacion. */
  filasPorImportacion: 3000,
} as const;

/** Una fila tal como se leyo (o se corrigio en la vista previa). */
export const filaPadronSchema = z.object({
  /** De donde salio: "Merito-26A Primer Semestre.pdf, fila 12". Solo para mostrar. */
  origen: z.string().max(200).default(''),
  apellidoPaterno: z.string().trim().max(60).default(''),
  apellidoMaterno: z.string().trim().max(60).nullable().default(null),
  nombres: z.string().trim().max(100).default(''),
  correo: z.string().trim().toLowerCase().max(150).nullable().default(null),
  anioIngreso: z.number().int().nullable().default(null),
  /** Estudiante (con año de ingreso) o docente (sin el). */
  tipo: z.enum(TipoPadron).default('ESTUDIANTE'),
});
export type FilaPadron = z.infer<typeof filaPadronSchema>;

export const TIPOS_PADRON: Record<TipoPadron, { singular: string; plural: string }> = {
  ESTUDIANTE: { singular: 'Estudiante', plural: 'Estudiantes' },
  DOCENTE: { singular: 'Docente', plural: 'Docentes' },
};

export const filasPadronSchema = z.object({
  filas: z.array(filaPadronSchema).min(1).max(LIMITES_PADRON.filasPorImportacion),
});

export type ClaseFila = 'NUEVA' | 'EXISTENTE' | 'CORREO_REPETIDO' | 'OTRO_DOMINIO' | 'INCOMPLETA';

export const CLASES_FILA: Record<ClaseFila, { texto: string; importa: boolean }> = {
  NUEVA: { texto: 'Nueva', importa: true },
  EXISTENTE: { texto: 'Ya está en el padrón', importa: false },
  CORREO_REPETIDO: { texto: 'Correo repetido', importa: false },
  OTRO_DOMINIO: { texto: 'Otro dominio', importa: false },
  INCOMPLETA: { texto: 'Fila incompleta', importa: false },
};

export interface FilaRevisada extends FilaPadron {
  /** El correo final (el de la fila o el generado con la regla). */
  correo: string | null;
  clase: ClaseFila;
  /** Por que: "Tambien en la fila 12 (Quispe Vargas)". */
  motivo: string | null;
  correoGenerado: boolean;
  apellidoCompuesto: boolean;
}

/** Lo que el padron ya tiene para un correo (para distinguir "ya existe" de "repetido"). */
export interface ExistenteEnPadron {
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  nombres: string;
}

const mismaPersona = (a: ExistenteEnPadron, b: ExistenteEnPadron): boolean =>
  parteDeCorreo(`${a.apellidoPaterno}${a.apellidoMaterno ?? ''}${a.nombres}`) ===
  parteDeCorreo(`${b.apellidoPaterno}${b.apellidoMaterno ?? ''}${b.nombres}`);

const nombreCorto = (f: ExistenteEnPadron): string =>
  limpiarEspacios(`${f.apellidoPaterno} ${f.apellidoMaterno ?? ''}, ${f.nombres}`);

/**
 * Clasifica cada fila de una importacion: nueva, ya existente (misma persona con el mismo
 * correo en el padron), correo repetido (dos filas del archivo con el mismo correo, o el
 * correo ya es de otra persona del padron), otro dominio o incompleta. Si una fila no trae
 * correo, se genera con la regla.
 */
export function clasificarFilas(
  filas: FilaPadron[],
  padron: ReadonlyMap<string, ExistenteEnPadron>,
  anioMaximo: number,
): FilaRevisada[] {
  const preparadas = filas.map((fila) => {
    const apellidoPaterno = nombrePropio(fila.apellidoPaterno);
    const apellidoMaterno = fila.apellidoMaterno ? nombrePropio(fila.apellidoMaterno) : null;
    const nombres = nombrePropio(fila.nombres);
    const traido = fila.correo ? limpiarEspacios(fila.correo).toLowerCase() : null;
    const estudiante = fila.tipo === 'ESTUDIANTE';
    // A un docente no se le pide año de ingreso: si la fila lo trae, se descarta.
    const anioIngreso = estudiante ? fila.anioIngreso : null;
    const completa = Boolean(apellidoPaterno && nombres && (!estudiante || anioIngreso));
    const correo =
      traido ??
      (apellidoPaterno && nombres
        ? correoInstitucional({ nombres, apellidoPaterno, apellidoMaterno })
        : null);
    return {
      ...fila,
      anioIngreso,
      apellidoPaterno,
      apellidoMaterno,
      nombres,
      correo,
      correoGenerado: !traido && correo !== null,
      apellidoCompuesto:
        esApellidoCompuesto(apellidoPaterno) || esApellidoCompuesto(apellidoMaterno),
      completa,
    };
  });

  const porCorreo = new Map<string, number[]>();
  preparadas.forEach((f, i) => {
    if (f.correo) porCorreo.set(f.correo, [...(porCorreo.get(f.correo) ?? []), i]);
  });

  return preparadas.map(({ completa, ...f }, i): FilaRevisada => {
    const base = { ...f, motivo: null };
    if (!completa || !f.correo) {
      const falta = [
        !f.apellidoPaterno && 'apellido paterno',
        !f.nombres && 'nombres',
        f.tipo === 'ESTUDIANTE' && !f.anioIngreso && 'año de ingreso',
      ].filter(Boolean);
      return { ...base, clase: 'INCOMPLETA', motivo: `Falta ${falta.join(', ') || 'el correo'}` };
    }
    if (f.anioIngreso !== null && (f.anioIngreso < 1960 || f.anioIngreso > anioMaximo)) {
      return {
        ...base,
        clase: 'INCOMPLETA',
        motivo: `Año de ingreso fuera de rango: ${f.anioIngreso}`,
      };
    }
    if (!esCorreoInstitucional(f.correo) || !/^[a-z0-9._-]+@/.test(f.correo)) {
      return { ...base, clase: 'OTRO_DOMINIO', motivo: `No es @${DOMINIO_INSTITUCIONAL}` };
    }
    // Primero el padron: la misma persona ya cargada es EXISTENTE aunque otra fila del archivo
    // traiga su correo (esa otra es la que choca).
    const existente = padron.get(f.correo);
    if (existente) {
      return mismaPersona(existente, f)
        ? { ...base, clase: 'EXISTENTE', motivo: null }
        : {
            ...base,
            clase: 'CORREO_REPETIDO',
            motivo: `Ese correo ya es de ${nombreCorto(existente)} en el padrón`,
          };
    }
    const otras = (porCorreo.get(f.correo) ?? []).filter((j) => j !== i);
    if (otras.length > 0) {
      const ejemplos = otras
        .slice(0, 2)
        .map((j) => {
          const otra = preparadas[j];
          return otra ? `${otra.origen || `fila ${j + 1}`} (${nombreCorto(otra)})` : '';
        })
        .join('; ');
      return { ...base, clase: 'CORREO_REPETIDO', motivo: `También en ${ejemplos}` };
    }
    return { ...base, clase: 'NUEVA' };
  });
}

/** Cuantas filas hay de cada clase. */
export function contarClases(filas: Pick<FilaRevisada, 'clase'>[]): Record<ClaseFila, number> {
  const cuenta: Record<ClaseFila, number> = {
    NUEVA: 0,
    EXISTENTE: 0,
    CORREO_REPETIDO: 0,
    OTRO_DOMINIO: 0,
    INCOMPLETA: 0,
  };
  for (const f of filas) cuenta[f.clase] += 1;
  return cuenta;
}

// ---------------------------------------------------------------------------
// API del padron
// ---------------------------------------------------------------------------

export const ESTADOS_PADRON: Record<EstadoPadron, string> = {
  PENDIENTE: 'Sin cuenta',
  REGISTRADO: 'Con cuenta',
  RETIRADO: 'Retirado',
};

/** Una persona del padron (el nombre viene de cuando solo tenia estudiantes). */
export interface EstudiantePadron {
  id: number;
  tipo: TipoPadron;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  nombres: string;
  correo: string;
  /** Solo estudiantes; null en un docente. */
  anioIngreso: number | null;
  estado: EstadoPadron;
}

export interface ListadoPadron {
  estudiantes: EstudiantePadron[];
  total: number;
  /** Contadores de estudiantes por año de ingreso (sin filtros), del mas reciente. */
  porAnio: { anio: number; pendientes: number; registrados: number; retirados: number }[];
  /** Cuantas personas hay de cada tipo, sin contar retirados (sin filtros). */
  porTipo: Record<TipoPadron, number>;
}

export const listarPadronSchema = z.object({
  q: z.string().trim().max(100).optional(),
  tipo: z.enum(TipoPadron).optional(),
  anio: z.coerce.number().int().min(1960).max(2100).optional(),
  estado: z.enum(['PENDIENTE', 'REGISTRADO', 'RETIRADO']).optional(),
});

const textoObligatorio = (max: number) => z.string().trim().min(1, 'Completa este campo').max(max);

/** Alta o edicion a mano (quien retoma la carrera, viene por traslado o un docente nuevo). */
export const estudiantePadronSchema = z
  .object({
    tipo: z.enum(TipoPadron).default('ESTUDIANTE'),
    apellidoPaterno: textoObligatorio(60),
    apellidoMaterno: z.string().trim().max(60).nullable(),
    nombres: textoObligatorio(100),
    /** Vacio: se genera con la regla. */
    correo: z.string().trim().toLowerCase().max(150).nullable(),
    /** Solo estudiantes: en un docente se ignora. */
    anioIngreso: z.number().int().min(1960).max(2100).nullable().default(null),
  })
  .refine((d) => d.tipo === 'DOCENTE' || d.anioIngreso !== null, {
    path: ['anioIngreso'],
    message: 'Completa el año de ingreso',
  })
  .transform((d) => (d.tipo === 'DOCENTE' ? { ...d, anioIngreso: null } : d));
export type DatosEstudiantePadron = z.infer<typeof estudiantePadronSchema>;

export const quitarDelPadronSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(LIMITES_PADRON.filasPorImportacion),
});

export interface ResultadoQuitar {
  borrados: number;
  retirados: number;
}

export interface ResultadoImportar {
  importados: number;
}
