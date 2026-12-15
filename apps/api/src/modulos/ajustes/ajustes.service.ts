import { ESCUELA } from '@convoca/compartido';
import { env } from '../../config/env.js';
import { AppError } from '../../lib/app-error.js';
import { cifrar, descifrar } from '../../lib/cifrado.js';
import {
  enlaceWeb,
  probarServidorSmtp,
  registrarServidorSmtp,
  type ServidorSmtp,
} from '../../lib/correo.js';
import { cerradoEnDemo, esDemo } from '../../lib/demo.js';
import { prisma } from '../../lib/prisma.js';
import type {
  Ajustes,
  ConfiguracionCorreo,
  ConfigurarCorreo,
  ContactoAgregador,
  ProbarCorreo,
} from './ajustes.schema.js';

/**
 * Ajustes de la instalacion. El correo que envia los codigos lo configura un ADMIN desde el
 * panel (/admin/correo), no el entorno: asi la API arranca sin correo y el registro pasa por
 * la aprobacion del ADMIN hasta que haya un servidor probado. La contrasena SMTP se guarda
 * cifrada (lib/cifrado.ts) y no sale nunca de la API.
 */

const ID = 1;
const SIN_CORREO_EN_DEMO = 'En la demo no se configura el correo: no envía ninguno.';

type Fila = Awaited<ReturnType<typeof leerFila>>;

function leerFila() {
  return prisma.configuracion.findUnique({ where: { id: ID } });
}

/** El servidor guardado, con la contrasena descifrada (aunque no este probado). */
function servidorDe(fila: Fila): ServidorSmtp | null {
  if (!fila?.smtpHost || !fila.smtpPuerto || !fila.smtpUsuario || !fila.smtpRemitente) {
    return null;
  }
  const password = fila.smtpPasswordCifrada ? descifrar(fila.smtpPasswordCifrada) : null;
  if (password === null) return null;
  return {
    host: fila.smtpHost,
    puerto: fila.smtpPuerto,
    seguro: fila.smtpSeguro,
    usuario: fila.smtpUsuario,
    password,
    remitente: fila.smtpRemitente,
  };
}

const probado = (fila: Fila): boolean => fila?.correoProbadoEn != null && servidorDe(fila) !== null;

/**
 * Hay correo: un servidor guardado y probado (en la demo nunca). Con "consola" (desarrollo y
 * pruebas) tambien hace falta haberlo probado en el panel, para poder ensayar los dos modos.
 */
export async function correoActivo(): Promise<boolean> {
  if (env.CORREO_MODO === 'ninguno') return false;
  return probado(await leerFila());
}

// lib/correo.ts envia con el servidor activo que le da este servicio.
registrarServidorSmtp(async () => {
  const fila = await leerFila();
  return probado(fila) ? servidorDe(fila) : null;
});

export async function obtenerAjustes(): Promise<Ajustes> {
  return { demo: esDemo(), correo: await correoActivo() };
}

function aConfiguracion(fila: Fila): ConfiguracionCorreo {
  return {
    host: fila?.smtpHost ?? null,
    puerto: fila?.smtpPuerto ?? null,
    seguro: fila?.smtpSeguro ?? false,
    usuario: fila?.smtpUsuario ?? null,
    remitente: fila?.smtpRemitente ?? null,
    tieneContrasena: Boolean(fila?.smtpPasswordCifrada),
    probadoEn: fila?.correoProbadoEn?.toISOString() ?? null,
    activo: env.CORREO_MODO !== 'ninguno' && probado(fila),
    contactoAgregador: fila?.contactoAgregador ?? null,
  };
}

export async function obtenerConfiguracionCorreo(): Promise<ConfiguracionCorreo> {
  return aConfiguracion(await leerFila());
}

/**
 * Guarda el servidor de correo. Cualquier cambio borra la prueba anterior: hasta que la
 * nueva pase, el registro vuelve a la aprobacion del ADMIN. La contrasena vacia conserva la
 * guardada; la primera vez es obligatoria.
 */
export async function configurarCorreo(datos: ConfigurarCorreo): Promise<ConfiguracionCorreo> {
  cerradoEnDemo(SIN_CORREO_EN_DEMO);
  const actual = await leerFila();
  const password = datos.password ? datos.password : null;
  if (!password && !actual?.smtpPasswordCifrada) {
    throw AppError.solicitudInvalida('Escribe la contraseña de aplicación');
  }
  const cambios = {
    smtpHost: datos.host,
    smtpPuerto: datos.puerto,
    smtpSeguro: datos.seguro,
    smtpUsuario: datos.usuario,
    smtpRemitente: datos.remitente,
    ...(password ? { smtpPasswordCifrada: cifrar(password) } : {}),
  };
  const igual =
    actual !== null &&
    !password &&
    actual.smtpHost === cambios.smtpHost &&
    actual.smtpPuerto === cambios.smtpPuerto &&
    actual.smtpSeguro === cambios.smtpSeguro &&
    actual.smtpUsuario === cambios.smtpUsuario &&
    actual.smtpRemitente === cambios.smtpRemitente;
  const data = { ...cambios, ...(igual ? {} : { correoProbadoEn: null }) };
  const fila = await prisma.configuracion.upsert({
    where: { id: ID },
    create: { id: ID, ...data },
    update: data,
  });
  return aConfiguracion(fila);
}

/** Envia el correo de prueba con lo guardado; si llega al servidor, el correo queda activo. */
export async function probarCorreo({ para }: ProbarCorreo): Promise<ConfiguracionCorreo> {
  cerradoEnDemo(SIN_CORREO_EN_DEMO);
  const smtp = servidorDe(await leerFila());
  if (!smtp) {
    throw new AppError(409, 'CORREO_SIN_GUARDAR', 'Guarda los datos del correo antes de probarlo.');
  }
  await probarServidorSmtp(smtp, {
    para,
    asunto: 'Correo de prueba de Convoca',
    texto: [
      'Si lees esto, Convoca ya puede enviar correos.',
      '',
      'Desde ahora, quien crea su cuenta recibe un código en su correo institucional y',
      '«Olvidé mi contraseña» vuelve a funcionar.',
      '',
      `Convoca · ${ESCUELA.corto}`,
    ].join('\n'),
    boton: { texto: 'Abrir Convoca', url: enlaceWeb('/') },
  });
  const fila = await prisma.configuracion.update({
    where: { id: ID },
    data: { correoProbadoEn: new Date() },
  });
  return aConfiguracion(fila);
}

/** El correo que va en el User-Agent del agregador (null: ninguno). */
export async function configurarContactoAgregador({
  contacto,
}: ContactoAgregador): Promise<ConfiguracionCorreo> {
  const fila = await prisma.configuracion.upsert({
    where: { id: ID },
    create: { id: ID, contactoAgregador: contacto },
    update: { contactoAgregador: contacto },
  });
  return aConfiguracion(fila);
}
