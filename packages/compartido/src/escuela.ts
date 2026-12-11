/**
 * Datos de la escuela, en un solo lugar: los usan la interfaz (encabezado, pie, login) y
 * los documentos que se generen. En espacios chicos va `corto` ("EFPISC · UNDAC"); donde
 * hay espacio, el nombre completo.
 */
export const ESCUELA = {
  sigla: 'EFPISC',
  nombre: 'Escuela de Formación Profesional de Ingeniería de Sistemas y Computación',
  facultad: 'Facultad de Ingeniería',
  universidad: 'Universidad Nacional Daniel Alcides Carrión',
  siglaUniversidad: 'UNDAC',
  ciudad: 'Cerro de Pasco, Perú',
  web: 'https://www.undac.edu.pe',
  corto: 'EFPISC · UNDAC',
} as const;
