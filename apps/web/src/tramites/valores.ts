/**
 * Conversion entre lo que guarda la API (solicitudes.datos y columnas) y lo que muestran
 * los controles del formulario (texto), y validacion con el mismo esquema que usa la API.
 */
import {
  construirEsquemaDatos,
  type Campo,
  type DetalleSolicitud,
  type EditarSolicitud,
} from '@convoca/compartido';

/** Lo que guarda el formulario: todo texto, salvo los si/no. Los archivos van aparte. */
export interface ValoresFormulario {
  datos: Record<string, string | boolean>;
  eventoId: string;
  docenteResponsableId: string;
  fechaSalida: string;
  fechaRetorno: string;
  montoSolicitado: string;
}

export type CampoColumna = Exclude<keyof ValoresFormulario, 'datos'>;

export const COLUMNAS: CampoColumna[] = [
  'eventoId',
  'docenteResponsableId',
  'fechaSalida',
  'fechaRetorno',
  'montoSolicitado',
];

export function valoresIniciales(detalle: DetalleSolicitud): ValoresFormulario {
  const datos: Record<string, string | boolean> = {};
  for (const campo of detalle.tipo.esquemaCampos) {
    if (campo.tipo === 'archivo') continue;
    const valor = detalle.datos[campo.clave];
    datos[campo.clave] =
      campo.tipo === 'booleano'
        ? valor === true
        : typeof valor === 'string' || typeof valor === 'number'
          ? String(valor)
          : '';
  }
  return {
    datos,
    eventoId: detalle.evento ? String(detalle.evento.id) : '',
    docenteResponsableId: detalle.docenteResponsable ? String(detalle.docenteResponsable.id) : '',
    fechaSalida: detalle.fechaSalida ?? '',
    fechaRetorno: detalle.fechaRetorno ?? '',
    montoSolicitado: detalle.montoSolicitado ? String(Number(detalle.montoSolicitado)) : '',
  };
}

/** Valor de un campo de datos tal como lo espera la API ("" se manda como null: borra). */
export function valorDeDatos(campo: Campo, valor: string | boolean | undefined): unknown {
  if (campo.tipo === 'booleano') return valor === true;
  if (typeof valor !== 'string' || valor.trim() === '') return null;
  if (campo.tipo === 'numero') return Number(valor.replace(',', '.'));
  return campo.tipo === 'texto' ? valor.trim() : valor;
}

const aId = (v: string): number | null => (v ? Number(v) : null);

export function valorDeColumna(
  columna: CampoColumna,
  valor: string,
): EditarSolicitud[CampoColumna] {
  switch (columna) {
    case 'eventoId':
    case 'docenteResponsableId':
      return aId(valor);
    case 'montoSolicitado':
      return valor.trim() ? Number(valor.replace(',', '.')) : null;
    default:
      return valor || null;
  }
}

/** Mensaje en espanol para un campo: los de zod por defecto no lo son. */
function mensajeDeCampo(campo: Campo, presente: boolean, original: string): string {
  if (!presente) {
    return campo.tipo === 'archivo'
      ? `Te falta adjuntar: ${campo.etiqueta.toLowerCase()}`
      : 'Completa este campo';
  }
  if (campo.tipo === 'numero') return 'Escribe un número';
  return original;
}

/**
 * Valida un campo suelto (para el borrador, nada es obligatorio todavia) o todo el
 * formulario (para enviar). Devuelve errores por clave de campo.
 */
export function validarDatos(
  campos: Campo[],
  datos: Record<string, unknown>,
  { completo }: { completo: boolean },
): Record<string, string> {
  const presentes = Object.fromEntries(
    Object.entries(datos).filter(([, v]) => v !== null && v !== undefined),
  );
  const resultado = construirEsquemaDatos(campos, { parcial: !completo }).safeParse(presentes);
  if (resultado.success) return {};
  const errores: Record<string, string> = {};
  for (const issue of resultado.error.issues) {
    const clave = String(issue.path[0] ?? '');
    const campo = campos.find((c) => c.clave === clave);
    if (!campo || errores[clave]) continue;
    errores[clave] = mensajeDeCampo(campo, clave in presentes, issue.message);
  }
  return errores;
}

/** La cadena tiene un paso que firma el docente responsable. */
export const pideDocente = (detalle: DetalleSolicitud): boolean =>
  detalle.tipo.pasos.some((p) => p.rolAprobador === 'TUTOR' || p.rolAprobador === 'DOCENTE');

/** Lo que la maquina de estados exige al enviar y que vive en columnas, no en datos. */
export function validarColumnas(
  detalle: DetalleSolicitud,
  v: ValoresFormulario,
): Partial<Record<CampoColumna, string>> {
  const errores: Partial<Record<CampoColumna, string>> = {};
  if (detalle.tipo.requiereEvento && !v.eventoId) errores.eventoId = 'Elige el evento';
  if (pideDocente(detalle) && !v.docenteResponsableId) {
    errores.docenteResponsableId = 'Elige a tu docente responsable';
  }
  if (detalle.tipo.pideFechas) {
    if (!v.fechaSalida) errores.fechaSalida = 'Indica desde cuándo no asistirás';
    if (!v.fechaRetorno) errores.fechaRetorno = 'Indica hasta cuándo';
    if (v.fechaSalida && v.fechaRetorno && v.fechaRetorno < v.fechaSalida) {
      errores.fechaRetorno = 'Es anterior a la fecha de salida';
    }
  }
  if (detalle.tipo.permiteMonto) {
    const monto = Number(v.montoSolicitado.replace(',', '.'));
    if (!v.montoSolicitado.trim() || !(monto > 0)) {
      errores.montoSolicitado = 'Indica el monto que solicitas';
    }
  }
  return errores;
}

/** Textos largos por su clave: se muestran como area de texto. */
export const esTextoLargo = (campo: Campo): boolean =>
  campo.tipo === 'texto' &&
  /descripcion|detalle|objetivo|propuesta|justificacion|motivo/i.test(campo.clave);
