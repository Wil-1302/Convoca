/**
 * Registro de estudiantes con su correo institucional, recuperacion de contrasena y alta
 * de personal por el admin. Los codigos por correo son de 6 digitos.
 */
import { z } from 'zod';
import { RolUsuario, type TipoPadron } from './enums.js';

export const CODIGO_CORREO = {
  digitos: 6,
  minutosVigencia: 15,
  intentosMaximos: 5,
  /** Envios por correo y proposito en una hora. */
  enviosPorHora: 5,
  /** Espera minima entre dos envios. */
  segundosEntreEnvios: 60,
} as const;

export const MINIMO_CONTRASENA = 10;

export const MENSAJE_FUERA_DEL_PADRON =
  'Este correo no está en el padrón de la EFPISC. Si eres estudiante o docente de la escuela, pide a dirección que te agregue.';

const correo = z.string().trim().toLowerCase().min(3).max(150);
const codigo = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'El código tiene 6 dígitos');
export const contrasenaSchema = z
  .string()
  .min(MINIMO_CONTRASENA, `Usa al menos ${MINIMO_CONTRASENA} caracteres`)
  .max(200)
  .refine((c) => c.trim() === c, 'No empieces ni termines con un espacio');

export const pedirCodigoSchema = z.object({ correo });
export const verificarCodigoSchema = z.object({ correo, codigo });

const etiquetas = z
  .array(z.string().trim().min(1).max(40))
  .max(15)
  .transform((lista) => [...new Set(lista)]);

/**
 * Lo que completa quien se registra (el nombre viene del padron y no se edita). El semestre
 * solo lo pide a un estudiante: a un docente no se le pide (y si llega, se ignora).
 */
export const perfilEstudianteSchema = z.object({
  ciclo: z.number().int().min(1).max(10).nullable().default(null),
  telefono: z
    .string()
    .trim()
    .regex(/^9\d{8}$/, 'Un celular de 9 dígitos que empieza con 9')
    .nullable(),
  intereses: etiquetas,
  tecnologias: etiquetas,
});

export const completarRegistroSchema = verificarCodigoSchema
  .extend({ password: contrasenaSchema })
  .and(perfilEstudianteSchema);
export type CompletarRegistro = z.infer<typeof completarRegistroSchema>;

/**
 * Registro sin correo configurado: el mismo formulario sin codigo. La cuenta nace pendiente
 * y no entra hasta que un ADMIN la aprueba.
 */
export const solicitarCuentaSchema = pedirCodigoSchema
  .extend({ password: contrasenaSchema })
  .and(perfilEstudianteSchema);
export type SolicitarCuenta = z.infer<typeof solicitarCuentaSchema>;

/** Sin correo, lo unico que se dice de un correo del padron antes de pedir la cuenta. */
export interface TipoParaRegistro {
  tipo: TipoPadron;
}

export interface CuentaSolicitada {
  pendiente: true;
}

export const MENSAJE_CUENTA_PENDIENTE =
  'Tu cuenta está pendiente de aprobación. Podrás entrar cuando la administración la apruebe.';

export const cambiarContrasenaSchema = verificarCodigoSchema.extend({ password: contrasenaSchema });

/** «Cambiar mi contraseña» con sesion: la actual y la nueva (distinta). */
export const cambiarMiContrasenaSchema = z
  .object({
    actual: z.string().min(1, 'Escribe tu contraseña actual').max(200),
    nueva: contrasenaSchema,
  })
  .refine((d) => d.nueva !== d.actual, {
    path: ['nueva'],
    error: 'Elige una contraseña distinta de la actual',
  });
export type CambiarMiContrasena = z.infer<typeof cambiarMiContrasenaSchema>;

/** Respuesta al verificar el codigo de registro: lo que el padron dice de esa persona. */
export interface DatosDelPadron {
  nombres: string;
  apellidos: string;
  correo: string;
  /** Estudiante o docente: decide que se le pide y con que roles nace la cuenta. */
  tipo: TipoPadron;
  /** Solo estudiantes. */
  anioIngreso: number | null;
}

/** Los roles con que nace la cuenta de quien se registra desde el padron. */
export const ROLES_AL_REGISTRARSE: Record<TipoPadron, readonly RolUsuario[]> = {
  ESTUDIANTE: [RolUsuario.ESTUDIANTE],
  DOCENTE: [RolUsuario.DOCENTE, RolUsuario.TUTOR],
};

export interface CodigoEnviado {
  /** Cuando vence (ISO). */
  venceEn: string;
  /** Desde cuando se puede pedir otro (ISO). */
  reenviarDesde: string;
}

/** Sugerencias para el perfil; el estudiante puede escribir otras. */
export const SUGERENCIAS_INTERESES = [
  'Desarrollo web',
  'Inteligencia artificial',
  'Ciencia de datos',
  'Ciberseguridad',
  'Robótica',
  'Videojuegos',
  'Emprendimiento',
  'Investigación',
] as const;

export const SUGERENCIAS_TECNOLOGIAS = [
  'JavaScript',
  'TypeScript',
  'Python',
  'Java',
  'C++',
  'SQL',
  'React',
  'Node.js',
  'Docker',
  'Linux',
] as const;

// ---------------------------------------------------------------------------
// Personal: lo crea el admin (los estudiantes se registran solos)
// ---------------------------------------------------------------------------

export const ROLES_DE_PERSONAL = [
  RolUsuario.DOCENTE,
  RolUsuario.TUTOR,
  RolUsuario.SECRETARIA,
  RolUsuario.DIRECTOR,
  RolUsuario.DECANO,
  RolUsuario.PROMOTOR,
  RolUsuario.ADMIN,
] as const;

const rolDePersonal = z.enum(ROLES_DE_PERSONAL);

/**
 * Cuenta de personal: el admin le pone sus roles y una contrasena (la escribe o la genera la
 * web), que la persona tiene que cambiar al entrar por primera vez. No sale ningun correo.
 */
export const crearPersonalSchema = z.object({
  email: z.email('Escribe un correo válido').trim().toLowerCase().max(150),
  nombres: z.string().trim().min(2).max(100),
  apellidos: z.string().trim().min(2).max(100),
  roles: z
    .array(rolDePersonal)
    .min(1, 'Elige al menos un rol')
    .max(ROLES_DE_PERSONAL.length)
    .transform((roles) => [...new Set(roles)]),
  password: contrasenaSchema,
});
export type CrearPersonal = z.infer<typeof crearPersonalSchema>;

/** Un cambio a la vez: agregar un rol, quitar un rol o activar / desactivar la cuenta. */
export const editarUsuarioSchema = z
  .object({ agregarRol: rolDePersonal, quitarRol: rolDePersonal, activo: z.boolean() })
  .partial()
  .refine(
    (d) => [d.agregarRol, d.quitarRol, d.activo].filter((v) => v !== undefined).length === 1,
    'Envía un solo cambio: agregarRol, quitarRol o activo',
  );
export type EditarUsuario = z.infer<typeof editarUsuarioSchema>;

/** Como se nombra a una persona por su rol ("Docente", "Secretaría"): chips, listas y el
 * correo de bienvenida. Distinto de NOMBRES_ROL, que nombra el paso de una cadena. */
export const ROL_DE_PERSONA: Record<RolUsuario, string> = {
  ESTUDIANTE: 'Estudiante',
  DOCENTE: 'Docente',
  TUTOR: 'Tutor',
  SECRETARIA: 'Secretaría',
  DIRECTOR: 'Director',
  DECANO: 'Decano',
  PROMOTOR: 'Promotor',
  ADMIN: 'Administrador',
};

/** De quien: personal (por defecto: alguien con un rol vigente que no es ESTUDIANTE, o sin
 * roles), estudiantes o todas las cuentas. Con `rol`, manda el rol. */
export const ALCANCES_USUARIOS = ['personal', 'estudiantes', 'todos'] as const;
export type AlcanceUsuarios = (typeof ALCANCES_USUARIOS)[number];

export const listarUsuariosSchema = z.object({
  q: z.string().trim().max(100).optional(),
  rol: z.enum(RolUsuario).optional(),
  alcance: z.enum(ALCANCES_USUARIOS).default('personal'),
});

export interface UsuarioAdmin {
  id: number;
  nombres: string;
  apellidos: string;
  email: string;
  activo: boolean;
  /** Roles vigentes hoy. */
  roles: RolUsuario[];
  /** Esta en el padron (su rol ESTUDIANTE viene de ahi, no de esta pantalla). */
  enPadron: boolean;
}

/** Respuesta al crear una cuenta de personal (la contrasena nunca vuelve en la respuesta). */
export type PersonalCreado = UsuarioAdmin;

/** Una cuenta que pidio alguien del padron sin correo configurado y espera al ADMIN. */
export interface CuentaPendiente {
  id: number;
  nombres: string;
  apellidos: string;
  email: string;
  tipo: TipoPadron;
  /** Solo estudiantes. */
  anioIngreso: number | null;
  ciclo: number | null;
  /** Cuando la pidio (ISO). */
  pedidaEn: string;
}

/** El ADMIN restablece la contrasena de una cuenta: temporal, se cambia al entrar. */
export const restablecerContrasenaSchema = z.object({ password: contrasenaSchema });
export type RestablecerContrasena = z.infer<typeof restablecerContrasenaSchema>;

// ---------------------------------------------------------------------------
// Correo y agregador, configurados desde el panel (/admin/correo)
// ---------------------------------------------------------------------------

const correoValido = z.email('Escribe un correo válido').trim().toLowerCase().max(150);

/**
 * El servidor de correo. La contrasena de aplicacion se escribe solo para cambiarla: vacia,
 * se conserva la guardada (nunca vuelve al navegador).
 */
export const configurarCorreoSchema = z.object({
  host: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Escribe el servidor')
    .max(200)
    .regex(/^[a-z0-9.-]+$/, 'Solo el nombre del servidor, p. ej. smtp.gmail.com'),
  puerto: z.coerce.number().int().min(1).max(65535),
  /** true: TLS desde el inicio (465). false: STARTTLS (587). */
  seguro: z.boolean(),
  usuario: z.string().trim().min(3, 'Escribe la cuenta').max(150),
  password: z
    .string()
    .max(200)
    .transform((p) => p.replace(/\s+/g, ''))
    .optional(),
  remitente: z.string().trim().min(3, 'Escribe el remitente').max(200),
});
export type ConfigurarCorreo = z.infer<typeof configurarCorreoSchema>;

export const probarCorreoSchema = z.object({ para: correoValido });
export type ProbarCorreo = z.infer<typeof probarCorreoSchema>;

/** Va en el User-Agent de cada peticion del agregador a otro sitio. Vacio: ninguno. */
export const contactoAgregadorSchema = z.object({
  contacto: z.union([correoValido, z.literal('').transform(() => null), z.null()]),
});
export type ContactoAgregador = z.infer<typeof contactoAgregadorSchema>;

/** Lo que el panel muestra del correo (la contrasena nunca: solo si hay una guardada). */
export interface ConfiguracionCorreo {
  host: string | null;
  puerto: number | null;
  seguro: boolean;
  usuario: string | null;
  remitente: string | null;
  tieneContrasena: boolean;
  /** Cuando paso la ultima prueba (ISO); null si nunca o si se cambio despues. */
  probadoEn: string | null;
  /** Probado: el registro va con codigo por correo. */
  activo: boolean;
  contactoAgregador: string | null;
}
