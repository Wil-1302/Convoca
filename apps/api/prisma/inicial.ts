/**
 * Carga inicial de produccion: el catalogo (tipos de tramite con sus cadenas y las fuentes del
 * agregador), el primer DIRECTOR y la primera cuenta ADMIN (la que despues crea al resto del
 * personal y carga el padron). Sin usuarios ni datos de prueba: eso es seed.ts, que se niega
 * a correr en produccion.
 *
 * Uso (desde la raiz del repositorio en el servidor):
 *   make prod-inicial
 *
 * Datos por variables: DIRECTOR_EMAIL, DIRECTOR_NOMBRES, DIRECTOR_APELLIDOS y ADMIN_EMAIL,
 * ADMIN_NOMBRES, ADMIN_APELLIDOS. Si los dos correos son el mismo, se crea una sola cuenta con
 * los dos roles. Con DIRECTOR_EMAIL vacio no se crea el DIRECTOR: el ADMIN lo crea despues desde
 * «Cuentas» con una contrasena asignada que esa persona cambia al entrar. Las contrasenas nunca van en una variable ni en un archivo: se piden por la
 * terminal (sin eco) o, si la entrada no es una terminal, se leen de stdin, una por linea y
 * en este orden: la del DIRECTOR y luego la del ADMIN (solo las de las cuentas que se crean).
 *
 * Idempotente: se puede volver a correr para recargar el catalogo. Si ya hay un DIRECTOR (o
 * un ADMIN) vigente y activo no crea otro ni pide su contrasena, y nunca cambia una cuenta
 * que ya existe.
 */
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { PrismaPg } from '@prisma/adapter-pg';
import { z } from 'zod';
import { PrismaClient, RolUsuario } from '../src/generated/prisma/client.js';
import { hashPassword } from '../src/lib/password.js';
import { cargarFuentes, cargarTramites } from './catalogo.js';

const esquemaCuenta = (prefijo: 'DIRECTOR' | 'ADMIN') =>
  z.object({
    [`${prefijo}_EMAIL`]: z.email().trim().toLowerCase().max(150),
    [`${prefijo}_NOMBRES`]: z.string().trim().min(2).max(100),
    [`${prefijo}_APELLIDOS`]: z.string().trim().min(2).max(100),
  });

const MINIMO_PASSWORD = 12;

function problemaPassword(password: string): string | null {
  if (password.length < MINIMO_PASSWORD) {
    return `La contrasena debe tener al menos ${MINIMO_PASSWORD} caracteres`;
  }
  if (password.length > 200) return 'La contrasena no puede pasar de 200 caracteres';
  if (password.trim() !== password) return 'La contrasena no puede empezar ni terminar en espacio';
  return null;
}

/** Fecha de hoy en Lima como fecha sin hora (columnas @db.Date). */
function hoyEnLima(): Date {
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
  return new Date(`${dia}T00:00:00Z`);
}

/** Lineas de stdin cuando no es una terminal (se leen una sola vez, todas). */
let lineasDeStdin: Promise<string[]> | undefined;
async function siguienteLinea(): Promise<string> {
  lineasDeStdin ??= (async () => {
    const lineas: string[] = [];
    for await (const linea of createInterface({ input: process.stdin })) lineas.push(linea);
    return lineas;
  })();
  return (await lineasDeStdin).shift() ?? '';
}

async function leerPassword(quien: string): Promise<string> {
  if (!process.stdin.isTTY) return siguienteLinea();
  // Terminal: se pide dos veces sin mostrar lo que se escribe.
  const silencio = new Writable({
    write(_trozo, _codificacion, listo) {
      listo();
    },
  });
  const preguntar = async (texto: string): Promise<string> => {
    process.stdout.write(texto);
    const lector = createInterface({ input: process.stdin, output: silencio, terminal: true });
    const respuesta = await lector.question('');
    lector.close();
    process.stdout.write('\n');
    return respuesta;
  };
  const primera = await preguntar(`Contrasena de ${quien}: `);
  const segunda = await preguntar('Repitela: ');
  if (primera !== segunda) throw new Error('Las contrasenas no coinciden');
  return primera;
}

interface CuentaInicial {
  email: string;
  nombres: string;
  apellidos: string;
  roles: RolUsuario[];
}

function leerCuenta(prefijo: 'DIRECTOR' | 'ADMIN'): CuentaInicial {
  const datos = esquemaCuenta(prefijo).safeParse(process.env);
  if (!datos.success) {
    const problemas = datos.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Variables invalidas para el ${prefijo} inicial:\n${problemas.join('\n')}`);
  }
  const valor = (campo: string): string => String(datos.data[`${prefijo}_${campo}`]);
  return {
    email: valor('EMAIL'),
    nombres: valor('NOMBRES'),
    apellidos: valor('APELLIDOS'),
    roles: [RolUsuario[prefijo]],
  };
}

/** El correo de quien ya tiene ese rol vigente y la cuenta activa, si alguien lo tiene. */
async function vigenteCon(prisma: PrismaClient, rol: RolUsuario): Promise<string | null> {
  const hoy = hoyEnLima();
  const fila = await prisma.rolAsignado.findFirst({
    where: {
      rol,
      vigenteDesde: { lte: hoy },
      OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: hoy } }],
      usuario: { activo: true },
    },
    select: { usuario: { select: { email: true } } },
  });
  return fila?.usuario.email ?? null;
}

/**
 * El primer DIRECTOR y el primer ADMIN. Lee y valida las variables de los dos antes de pedir
 * ninguna contrasena, para no dejar uno creado y el otro a medias por un dato mal escrito.
 */
async function crearCuentasIniciales(prisma: PrismaClient): Promise<void> {
  const pendientes: CuentaInicial[] = [];
  for (const prefijo of ['DIRECTOR', 'ADMIN'] as const) {
    const rol = RolUsuario[prefijo];
    const existente = await vigenteCon(prisma, rol);
    if (existente) {
      console.log(`  ${prefijo}: ya existe (${existente}); no se crea otro`);
      continue;
    }
    if (prefijo === 'DIRECTOR' && !process.env.DIRECTOR_EMAIL?.trim()) {
      console.log('  DIRECTOR: sin DIRECTOR_EMAIL; se crea despues desde «Cuentas»');
      continue;
    }
    const cuenta = leerCuenta(prefijo);
    const misma = pendientes.find((p) => p.email === cuenta.email);
    if (misma) {
      misma.roles.push(rol); // el mismo correo para los dos roles: una sola cuenta
      continue;
    }
    if (await prisma.usuario.findUnique({ where: { email: cuenta.email }, select: { id: true } })) {
      throw new Error(
        `${cuenta.email} ya tiene cuenta y no es ${prefijo} vigente. Asignale el rol desde la ` +
          'pantalla de usuarios o usa otro email: este comando no cambia cuentas existentes.',
      );
    }
    pendientes.push(cuenta);
  }

  const hoy = hoyEnLima();
  for (const cuenta of pendientes) {
    const password = await leerPassword(`${cuenta.roles.join(' y ')} (${cuenta.email})`);
    const problema = problemaPassword(password);
    if (problema) throw new Error(problema);
    // Un solo INSERT con sus roles anidados: o queda todo o nada.
    await prisma.usuario.create({
      data: {
        email: cuenta.email,
        nombres: cuenta.nombres,
        apellidos: cuenta.apellidos,
        passwordHash: await hashPassword(password),
        activo: true,
        roles: { create: cuenta.roles.map((rol) => ({ rol, vigenteDesde: hoy })) },
      },
    });
    console.log(`  ${cuenta.roles.join(' y ')}: ${cuenta.email} creado`);
  }
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('Falta DATABASE_URL');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  try {
    console.log('Carga inicial de Convoca...');
    await cargarTramites(prisma);
    // En produccion nada se verifica solo: un ADMIN decide si la fuente es confiable.
    await cargarFuentes(prisma, { autoVerificar: false, actualizar: false });
    await crearCuentasIniciales(prisma);
    console.log('Carga inicial completa.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
