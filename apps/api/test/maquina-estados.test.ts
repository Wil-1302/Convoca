import type { Campo, EstadoSolicitud } from '@convoca/compartido';
import { describe, expect, it } from 'vitest';
import { AppError } from '../src/lib/app-error.js';
import {
  ACCIONES,
  ESTADOS,
  transicion,
  validarEnvio,
  type Accion,
  type ContextoDe,
  type PasoCadena,
  type Situacion,
} from '../src/dominio/solicitudes/maquina-estados.js';

// ---------------------------------------------------------------------------
// Datos de prueba
// ---------------------------------------------------------------------------

const campos: Campo[] = [
  { clave: 'motivo', etiqueta: 'Motivo', tipo: 'texto', obligatorio: true },
  { clave: 'fecha', etiqueta: 'Fecha', tipo: 'fecha', obligatorio: false },
];

/** TUTOR -> DIRECTOR -> DECANO, todos obligatorios. */
const cadena3: PasoCadena[] = [
  { orden: 1, rolAprobador: 'TUTOR', obligatorio: true },
  { orden: 2, rolAprobador: 'DIRECTOR', obligatorio: true },
  { orden: 3, rolAprobador: 'DECANO', obligatorio: true },
];
/** Un solo nivel: DIRECTOR. */
const cadena1: PasoCadena[] = [{ orden: 1, rolAprobador: 'DIRECTOR', obligatorio: true }];
/** SECRETARIA (opcional) -> DIRECTOR (opcional) -> DECANO. */
const cadenaOpcional: PasoCadena[] = [
  { orden: 1, rolAprobador: 'SECRETARIA', obligatorio: false },
  { orden: 2, rolAprobador: 'DIRECTOR', obligatorio: false },
  { orden: 3, rolAprobador: 'DECANO', obligatorio: true },
];

const enviarValido: ContextoDe<'enviar'> = {
  tramite: {
    esquemaCampos: campos,
    esGrupal: false,
    permiteMonto: false,
    pideFechas: false,
    pasos: cadena3,
  },
  datos: { motivo: 'Hackaton Andina' },
  fechaSalida: null,
  fechaRetorno: null,
  docenteResponsable: { id: 7, roles: ['TUTOR'] },
  participantes: 1,
  solicitaApoyo: false,
  montoSolicitado: null,
};

const INICIO = new Date('2027-03-10T13:00:00Z');

/** Un contexto valido por accion: con el, solo el par estado/accion decide. */
const contextos: { [A in Accion]: ContextoDe<A> } = {
  enviar: enviarValido,
  aprobar: { pasos: cadena3 },
  observar: { comentario: 'Falta la carta de aceptacion' },
  reenviar: {},
  rechazar: { comentario: 'No cumple los requisitos' },
  omitir: { pasos: cadenaOpcional },
  iniciar: { ahora: INICIO, fechaInicio: INICIO },
  cerrar: { reporteEntregado: true },
};

/** Situacion tipica de cada estado. */
const situaciones: Record<EstadoSolicitud, Situacion> = {
  BORRADOR: { estado: 'BORRADOR', pasoActual: null, firmas: [] },
  ENVIADA: { estado: 'ENVIADA', pasoActual: 1, firmas: [] },
  EN_REVISION: { estado: 'EN_REVISION', pasoActual: 2, firmas: [1] },
  OBSERVADA: { estado: 'OBSERVADA', pasoActual: 2, firmas: [1] },
  RECHAZADA: { estado: 'RECHAZADA', pasoActual: null, firmas: [1] },
  APROBADA: { estado: 'APROBADA', pasoActual: null, firmas: [1, 2, 3] },
  EN_CURSO: { estado: 'EN_CURSO', pasoActual: null, firmas: [1, 2, 3] },
  CERRADA: { estado: 'CERRADA', pasoActual: null, firmas: [1, 2, 3] },
};

/** Ejecuta y devuelve el AppError lanzado (falla si no lanza). */
function errorDe(fn: () => unknown): AppError {
  try {
    fn();
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
  throw new Error('Se esperaba un AppError y no se lanzo nada');
}

const codigoDe = (fn: () => unknown): string => errorDe(fn).codigo;

// ---------------------------------------------------------------------------
// Tabla completa estado x accion
// ---------------------------------------------------------------------------

describe('tabla de transiciones', () => {
  // [desde, accion, situacion de partida, contexto, estado esperado, paso esperado]
  const validas: [string, Situacion, Accion, ContextoDe<Accion>, EstadoSolicitud, number | null][] =
    [
      [
        'BORRADOR --enviar--> ENVIADA',
        situaciones.BORRADOR,
        'enviar',
        contextos.enviar,
        'ENVIADA',
        1,
      ],
      [
        'ENVIADA --aprobar--> EN_REVISION (quedan niveles)',
        situaciones.ENVIADA,
        'aprobar',
        { pasos: cadena3 },
        'EN_REVISION',
        2,
      ],
      [
        'ENVIADA --aprobar--> APROBADA (unico nivel)',
        situaciones.ENVIADA,
        'aprobar',
        { pasos: cadena1 },
        'APROBADA',
        null,
      ],
      [
        'EN_REVISION --aprobar--> EN_REVISION (quedan niveles)',
        situaciones.EN_REVISION,
        'aprobar',
        { pasos: cadena3 },
        'EN_REVISION',
        3,
      ],
      [
        'EN_REVISION --aprobar--> APROBADA (era el ultimo)',
        { estado: 'EN_REVISION', pasoActual: 3, firmas: [1, 2] },
        'aprobar',
        { pasos: cadena3 },
        'APROBADA',
        null,
      ],
      [
        'ENVIADA --observar--> OBSERVADA',
        situaciones.ENVIADA,
        'observar',
        contextos.observar,
        'OBSERVADA',
        1,
      ],
      [
        'EN_REVISION --observar--> OBSERVADA',
        situaciones.EN_REVISION,
        'observar',
        contextos.observar,
        'OBSERVADA',
        2,
      ],
      [
        'OBSERVADA --reenviar--> ENVIADA (sin firmas)',
        { estado: 'OBSERVADA', pasoActual: 1, firmas: [] },
        'reenviar',
        {},
        'ENVIADA',
        1,
      ],
      [
        'OBSERVADA --reenviar--> EN_REVISION (con firmas)',
        situaciones.OBSERVADA,
        'reenviar',
        {},
        'EN_REVISION',
        2,
      ],
      [
        'ENVIADA --rechazar--> RECHAZADA',
        situaciones.ENVIADA,
        'rechazar',
        contextos.rechazar,
        'RECHAZADA',
        null,
      ],
      [
        'EN_REVISION --rechazar--> RECHAZADA',
        situaciones.EN_REVISION,
        'rechazar',
        contextos.rechazar,
        'RECHAZADA',
        null,
      ],
      [
        'ENVIADA --omitir--> EN_REVISION (paso opcional vencido)',
        situaciones.ENVIADA,
        'omitir',
        contextos.omitir,
        'EN_REVISION',
        2,
      ],
      [
        'EN_REVISION --omitir--> EN_REVISION (paso opcional vencido)',
        situaciones.EN_REVISION,
        'omitir',
        contextos.omitir,
        'EN_REVISION',
        3,
      ],
      [
        'APROBADA --iniciar--> EN_CURSO',
        situaciones.APROBADA,
        'iniciar',
        contextos.iniciar,
        'EN_CURSO',
        null,
      ],
      [
        'EN_CURSO --cerrar--> CERRADA',
        situaciones.EN_CURSO,
        'cerrar',
        contextos.cerrar,
        'CERRADA',
        null,
      ],
    ];

  it('cubre las 14 transiciones de la especificacion (reenviar tiene dos salidas: 15 casos)', () => {
    expect(validas).toHaveLength(15);
    expect(new Set(validas.map(([, desde, accion]) => `${desde.estado}:${accion}`)).size).toBe(12);
  });

  it.each(validas)('%s', (_nombre, desde, accion, contexto, estado, pasoActual) => {
    expect(transicion(desde, accion, contexto)).toMatchObject({ estado, pasoActual });
  });

  // Todas las demas combinaciones (8 estados x 8 acciones - 12 pares validos = 52).
  const paresValidos = new Set(validas.map(([, desde, accion]) => `${desde.estado}:${accion}`));
  const invalidas = ESTADOS.flatMap((estado) =>
    ACCIONES.filter((accion) => !paresValidos.has(`${estado}:${accion}`)).map(
      (accion) => [estado, accion] as const,
    ),
  );

  it('las demas son 52 combinaciones', () => {
    expect(ESTADOS).toHaveLength(8);
    expect(ACCIONES).toHaveLength(8);
    expect(invalidas).toHaveLength(52);
  });

  it.each(invalidas)('%s --%s--> lanza error', (estado, accion) => {
    const error = errorDe(() => transicion(situaciones[estado], accion, contextos[accion]));
    const terminal = estado === 'RECHAZADA' || estado === 'CERRADA';
    expect(error.codigo).toBe(terminal ? 'ESTADO_TERMINAL' : 'TRANSICION_INVALIDA');
    expect(error.status).toBe(409);
  });
});

// ---------------------------------------------------------------------------
// Reglas
// ---------------------------------------------------------------------------

describe('enviar', () => {
  const enviar = (cambios: Partial<ContextoDe<'enviar'>>) =>
    transicion(situaciones.BORRADOR, 'enviar', { ...enviarValido, ...cambios });
  const conTramite = (cambios: Partial<ContextoDe<'enviar'>['tramite']>) => ({
    tramite: { ...enviarValido.tramite, ...cambios },
  });

  it('crea la cadena: queda en el primer nivel, sin firmas', () => {
    expect(enviar({})).toEqual({ estado: 'ENVIADA', pasoActual: 1, firmas: [] });
  });

  it('los niveles opcionales tambien forman la cadena: empieza por el primero', () => {
    const pasos: PasoCadena[] = [
      { orden: 1, rolAprobador: 'SECRETARIA', obligatorio: false },
      { orden: 2, rolAprobador: 'DIRECTOR', obligatorio: true },
    ];
    expect(enviar({ ...conTramite({ pasos }), docenteResponsable: null }).pasoActual).toBe(1);
  });

  it('si el tramite pide fechas, exige las dos y en orden', () => {
    const conFechas = conTramite({ pideFechas: true });
    expect(codigoDe(() => enviar({ ...conFechas, fechaSalida: '2026-12-08' }))).toBe(
      'FECHAS_REQUERIDAS',
    );
    expect(
      codigoDe(() =>
        enviar({ ...conFechas, fechaSalida: '2026-12-08', fechaRetorno: '2026-12-07' }),
      ),
    ).toBe('FECHAS_INVALIDAS');
    expect(
      enviar({ ...conFechas, fechaSalida: '2026-12-08', fechaRetorno: '2026-12-08' }).estado,
    ).toBe('ENVIADA');
  });

  it('validarEnvio aplica las mismas reglas sin cambiar de estado', () => {
    expect(() => {
      validarEnvio(enviarValido);
    }).not.toThrow();
    const error = errorDe(() => {
      validarEnvio({ ...enviarValido, datos: {} });
    });
    expect(error.codigo).toBe('DATOS_INVALIDOS');
  });

  it('falla con datos que no cumplen el esquema del tramite', () => {
    const error = errorDe(() => enviar({ datos: { fecha: 'ayer' } }));
    expect(error.codigo).toBe('DATOS_INVALIDOS');
    expect(error.status).toBe(400);
    expect(error.detalles).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ campo: 'motivo' }),
        expect.objectContaining({ campo: 'fecha' }),
      ]),
    );
  });

  it('falla sin docente responsable si la cadena tiene paso TUTOR o DOCENTE', () => {
    expect(codigoDe(() => enviar({ docenteResponsable: null }))).toBe(
      'DOCENTE_RESPONSABLE_REQUERIDO',
    );
    const conDocente = conTramite({
      pasos: [{ orden: 1, rolAprobador: 'DOCENTE', obligatorio: true }],
    });
    expect(codigoDe(() => enviar({ ...conDocente, docenteResponsable: null }))).toBe(
      'DOCENTE_RESPONSABLE_REQUERIDO',
    );
  });

  it('una cadena sin TUTOR ni DOCENTE no lo pide', () => {
    expect(enviar({ ...conTramite({ pasos: cadena1 }), docenteResponsable: null }).estado).toBe(
      'ENVIADA',
    );
  });

  it('falla si el docente responsable no tiene rol DOCENTE o TUTOR vigente', () => {
    expect(codigoDe(() => enviar({ docenteResponsable: { id: 7, roles: ['DIRECTOR'] } }))).toBe(
      'DOCENTE_RESPONSABLE_SIN_ROL',
    );
    // Cualquiera de los dos roles basta, sea cual sea el paso.
    expect(enviar({ docenteResponsable: { id: 7, roles: ['DOCENTE'] } }).estado).toBe('ENVIADA');
  });

  it('falla sin participantes si el tramite es grupal', () => {
    const grupal = conTramite({ esGrupal: true });
    expect(codigoDe(() => enviar({ ...grupal, participantes: 0 }))).toBe(
      'PARTICIPANTES_REQUERIDOS',
    );
    expect(enviar({ ...grupal, participantes: 3 }).estado).toBe('ENVIADA');
  });

  it('falla sin monto si el tramite lo permite y se pidio apoyo', () => {
    const conMonto = conTramite({ permiteMonto: true });
    expect(
      codigoDe(() => enviar({ ...conMonto, solicitaApoyo: true, montoSolicitado: null })),
    ).toBe('MONTO_REQUERIDO');
    expect(codigoDe(() => enviar({ ...conMonto, solicitaApoyo: true, montoSolicitado: 0 }))).toBe(
      'MONTO_REQUERIDO',
    );
    expect(enviar({ ...conMonto, solicitaApoyo: true, montoSolicitado: 350 }).estado).toBe(
      'ENVIADA',
    );
    expect(enviar({ ...conMonto, solicitaApoyo: false, montoSolicitado: null }).estado).toBe(
      'ENVIADA',
    );
  });

  it('falla si la cadena no tiene ningun nivel obligatorio', () => {
    const sinNiveles = conTramite({ pasos: [] });
    expect(codigoDe(() => enviar({ ...sinNiveles, docenteResponsable: null }))).toBe(
      'CADENA_VACIA',
    );
    const soloOpcionales = conTramite({
      pasos: [{ orden: 1, rolAprobador: 'DIRECTOR', obligatorio: false }],
    });
    expect(codigoDe(() => enviar({ ...soloOpcionales, docenteResponsable: null }))).toBe(
      'CADENA_VACIA',
    );
  });
});

describe('omitir', () => {
  it('un paso obligatorio no se omite', () => {
    const error = errorDe(() => transicion(situaciones.ENVIADA, 'omitir', { pasos: cadena3 }));
    expect(error.codigo).toBe('PASO_OBLIGATORIO');
    expect(error.status).toBe(409);
  });

  it('omitir el ultimo paso deja la solicitud APROBADA y cuenta como pasado', () => {
    const pasos: PasoCadena[] = [
      { orden: 1, rolAprobador: 'DIRECTOR', obligatorio: true },
      { orden: 2, rolAprobador: 'DECANO', obligatorio: false },
    ];
    const s = transicion({ estado: 'EN_REVISION', pasoActual: 2, firmas: [1] }, 'omitir', {
      pasos,
    });
    expect(s).toEqual({ estado: 'APROBADA', pasoActual: null, firmas: [1, 2] });
  });

  it('un paso opcional tambien se puede aprobar, observar o rechazar', () => {
    expect(transicion(situaciones.ENVIADA, 'aprobar', { pasos: cadenaOpcional }).pasoActual).toBe(
      2,
    );
    expect(transicion(situaciones.ENVIADA, 'observar', contextos.observar).estado).toBe(
      'OBSERVADA',
    );
  });
});

describe('observar y rechazar exigen comentario no vacio', () => {
  it.each(['observar', 'rechazar'] as const)('%s sin comentario', (accion) => {
    for (const comentario of ['', '   ', '\n\t']) {
      const error = errorDe(() => transicion(situaciones.EN_REVISION, accion, { comentario }));
      expect(error.codigo).toBe('COMENTARIO_REQUERIDO');
      expect(error.status).toBe(400);
    }
  });
});

describe('iniciar', () => {
  it('falla antes de la fecha de inicio', () => {
    const unMinutoAntes = new Date(INICIO.getTime() - 60_000);
    expect(
      codigoDe(() =>
        transicion(situaciones.APROBADA, 'iniciar', { ahora: unMinutoAntes, fechaInicio: INICIO }),
      ),
    ).toBe('ANTES_DE_INICIO');
  });

  it('pasa justo en la fecha de inicio y despues', () => {
    const despues = new Date(INICIO.getTime() + 86_400_000);
    for (const ahora of [INICIO, despues]) {
      expect(
        transicion(situaciones.APROBADA, 'iniciar', { ahora, fechaInicio: INICIO }).estado,
      ).toBe('EN_CURSO');
    }
  });
});

describe('cerrar', () => {
  it('falla sin reporte entregado', () => {
    expect(
      codigoDe(() => transicion(situaciones.EN_CURSO, 'cerrar', { reporteEntregado: false })),
    ).toBe('REPORTE_PENDIENTE');
  });
});

describe('estados terminales', () => {
  it.each(['RECHAZADA', 'CERRADA'] as const)('ninguna accion sale de %s', (estado) => {
    for (const accion of ACCIONES) {
      expect(codigoDe(() => transicion(situaciones[estado], accion, contextos[accion]))).toBe(
        'ESTADO_TERMINAL',
      );
    }
  });
});

// ---------------------------------------------------------------------------
// Recorridos
// ---------------------------------------------------------------------------

describe('recorridos', () => {
  it('reenviar despues de dos firmas conserva las dos y vuelve al nivel que observo', () => {
    let s = transicion(situaciones.BORRADOR, 'enviar', enviarValido);
    s = transicion(s, 'aprobar', { pasos: cadena3 }); // firma el nivel 1
    s = transicion(s, 'aprobar', { pasos: cadena3 }); // firma el nivel 2
    expect(s).toEqual({ estado: 'EN_REVISION', pasoActual: 3, firmas: [1, 2] });

    s = transicion(s, 'observar', { comentario: 'Adjunta el presupuesto' });
    expect(s).toEqual({ estado: 'OBSERVADA', pasoActual: 3, firmas: [1, 2] });

    s = transicion(s, 'reenviar', {});
    expect(s).toEqual({ estado: 'EN_REVISION', pasoActual: 3, firmas: [1, 2] });

    s = transicion(s, 'aprobar', { pasos: cadena3 });
    expect(s).toEqual({ estado: 'APROBADA', pasoActual: null, firmas: [1, 2, 3] });
  });

  it('una solicitud de un solo nivel pasa de ENVIADA a APROBADA directo', () => {
    const contexto = { ...enviarValido, tramite: { ...enviarValido.tramite, pasos: cadena1 } };
    let s = transicion(situaciones.BORRADOR, 'enviar', contexto);
    expect(s.estado).toBe('ENVIADA');
    s = transicion(s, 'aprobar', { pasos: cadena1 });
    expect(s).toEqual({ estado: 'APROBADA', pasoActual: null, firmas: [1] });
  });

  it('observada en el primer nivel, reenviada vuelve a ENVIADA', () => {
    let s = transicion(situaciones.BORRADOR, 'enviar', enviarValido);
    s = transicion(s, 'observar', { comentario: 'Corrige el motivo' });
    s = transicion(s, 'reenviar', {});
    expect(s).toEqual({ estado: 'ENVIADA', pasoActual: 1, firmas: [] });
  });

  it('recorrido completo hasta CERRADA', () => {
    const contexto = { ...enviarValido, tramite: { ...enviarValido.tramite, pasos: cadena1 } };
    let s = transicion(situaciones.BORRADOR, 'enviar', contexto);
    s = transicion(s, 'aprobar', { pasos: cadena1 });
    s = transicion(s, 'iniciar', { ahora: INICIO, fechaInicio: INICIO });
    s = transicion(s, 'cerrar', { reporteEntregado: true });
    expect(s).toEqual({ estado: 'CERRADA', pasoActual: null, firmas: [1] });
  });

  it('no muta la situacion que recibe', () => {
    const antes: Situacion = { estado: 'EN_REVISION', pasoActual: 2, firmas: [1] };
    const copia = structuredClone(antes);
    transicion(antes, 'aprobar', { pasos: cadena3 });
    expect(antes).toEqual(copia);
  });

  it('un paso actual que no esta en la cadena es un estado inconsistente', () => {
    expect(
      codigoDe(() =>
        transicion({ estado: 'EN_REVISION', pasoActual: 9, firmas: [1] }, 'aprobar', {
          pasos: cadena3,
        }),
      ),
    ).toBe('ESTADO_INCONSISTENTE');
  });
});
