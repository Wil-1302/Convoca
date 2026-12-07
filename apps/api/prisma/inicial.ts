/**
 * Carga inicial de produccion: el catalogo (tipos de tramite con sus cadenas y las fuentes del
 * agregador) y el primer DIRECTOR. Sin usuarios ni datos de prueba: eso es seed.ts, que se
 * niega a correr en produccion.
 *
 * Uso (desde la raiz del repositorio en el servidor):
 *   make prod-inicial
 *
 * Datos del DIRECTOR por variables: DIRECTOR_EMAIL, DIRECTOR_NOMBRES, DIRECTOR_APELLIDOS.
 * La contrasena nunca va en una variable ni en un archivo: se pide por la terminal (sin eco)
 * o, si la entrada no es una terminal, se lee la primera linea de stdin.
 *
 * Idempotente: se puede volver a correr para recargar el catalogo. Si el email ya existe no
 * cambia su contrasena ni sus datos, y si ya hay un DIRECTOR vigente no crea otro.
 */
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { PrismaPg } from '@prisma/adapter-pg';
import { z } from 'zod';
import { PrismaClient, RolUsuario } from '../src/generated/prisma/client.js';
import { hashPassword } from '../src/lib/password.js';
import { cargarFuentes, cargarTramites } from './catalogo.js';

const esquemaDirector = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  DIRECTOR_EMAIL: z.email().trim().toLowerCase().max(150),
  DIRECTOR_NOMBRES: z.string().trim().min(2).max(100),
  DIRECTOR_APELLIDOS: z.string().trim().min(2).max(100),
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

async function leerPassword(): Promise<string> {
  if (!process.stdin.isTTY) {
    const lector = createInterface({ input: process.stdin });
    for await (const linea of lector) {
      lector.close();
      return linea;
    }
    return '';
  }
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
  const primera = await preguntar('Contrasena del DIRECTOR: ');
  const segunda = await preguntar('Repitela: ');
  if (primera !== segunda) throw new Error('Las contrasenas no coinciden');
  return primera;
}

async function crearDirector(prisma: PrismaClient): Promise<void> {
  const datos = esquemaDirector.safeParse(process.env);
  if (!datos.success) {
    const problemas = datos.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Variables invalidas para el DIRECTOR inicial:\n${problemas.join('\n')}`);
  }
  const {
    DIRECTOR_EMAIL: email,
    DIRECTOR_NOMBRES: nombres,
    DIRECTOR_APELLIDOS: apellidos,
  } = datos.data;

  const hoy = hoyEnLima();
  const directorVigente = await prisma.rolAsignado.findFirst({
    where: {
      rol: RolUsuario.DIRECTOR,
      vigenteDesde: { lte: hoy },
      OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: hoy } }],
      usuario: { activo: true },
    },
    select: { usuario: { select: { email: true } } },
  });
  if (directorVigente) {
    console.log(`  DIRECTOR: ya existe (${directorVigente.usuario.email}); no se crea otro`);
    return;
  }
  if (await prisma.usuario.findUnique({ where: { email }, select: { id: true } })) {
    throw new Error(
      `${email} ya tiene cuenta y no es DIRECTOR vigente. Asignale el rol desde la base o ` +
        'usa otro email: este comando no cambia cuentas existentes.',
    );
  }

  const password = await leerPassword();
  const problema = problemaPassword(password);
  if (problema) throw new Error(problema);

  // Un solo INSERT con su rol anidado: o quedan los dos o ninguno.
  await prisma.usuario.create({
    data: {
      email,
      nombres,
      apellidos,
      passwordHash: await hashPassword(password),
      activo: true,
      roles: { create: { rol: RolUsuario.DIRECTOR, vigenteDesde: hoy } },
    },
  });
  console.log(`  DIRECTOR: ${email} creado`);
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
    await crearDirector(prisma);
    console.log('Carga inicial completa.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
