import type { Express } from 'express';
import { crearApp } from '../../src/app.js';
import type { RolUsuario } from '../../src/generated/prisma/client.js';
import { cifrar } from '../../src/lib/cifrado.js';
import { hashPassword } from '../../src/lib/password.js';
import { prisma } from '../../src/lib/prisma.js';
import { firmarAccessToken } from '../../src/lib/tokens.js';

export const PASSWORD = 'Clave-de-prueba-2026';

/** La app real con limites altos (el rate limit tiene su propio test). */
export function appDePruebas(): Express {
  return crearApp({ limites: { auth: 10_000, general: 10_000, busqueda: 10_000 } });
}

/**
 * Vacia todas las tablas. TRUNCATE no dispara los triggers de UPDATE/DELETE, asi que
 * tambien limpia aprobaciones y auditoria (solo en la base *_test).
 */
export async function limpiarBase(): Promise<void> {
  const [{ base } = { base: '' }] = await prisma.$queryRaw<
    { base: string }[]
  >`SELECT current_database() AS base`;
  if (!base.endsWith('_test')) throw new Error(`limpiarBase() se nego a vaciar "${base}"`);

  const tablas = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const lista = tablas.map((t) => `"${t.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE ${lista} RESTART IDENTITY CASCADE`);
}

// Misma referencia que el servicio: la fecha de hoy en Lima.
const hoy = (): Date =>
  new Date(
    `${new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date())}T00:00:00Z`,
  );
const diasDesdeHoy = (dias: number): Date => new Date(hoy().getTime() + dias * 86_400_000);

export interface RolDePrueba {
  rol: RolUsuario;
  /** Dias relativos a hoy. Por defecto desde hace un anio y sin fin. */
  desde?: number;
  hasta?: number | null;
}

let secuencia = 0;
let hashCompartido: Promise<string> | undefined;

export async function crearUsuario(
  roles: (RolUsuario | RolDePrueba)[],
  datos: { email?: string; activo?: boolean } = {},
): Promise<{ id: number; email: string }> {
  secuencia += 1;
  hashCompartido ??= hashPassword(PASSWORD);
  const email = datos.email ?? `usuario${secuencia}@convoca.test`;
  const usuario = await prisma.usuario.create({
    data: {
      email,
      nombres: `Nombre ${secuencia}`,
      apellidos: 'Prueba',
      passwordHash: await hashCompartido,
      activo: datos.activo ?? true,
      roles: {
        create: roles.map((r) => {
          const { rol, desde = -365, hasta = null } = typeof r === 'string' ? { rol: r } : r;
          return {
            rol,
            vigenteDesde: diasDesdeHoy(desde),
            vigenteHasta: hasta === null ? null : diasDesdeHoy(hasta),
          };
        }),
      },
    },
  });
  return { id: usuario.id, email };
}

export async function tokenPara(usuario: { id: number }): Promise<string> {
  return `Bearer ${await firmarAccessToken(usuario.id)}`;
}

/** Valor de una cookie en las cabeceras Set-Cookie de una respuesta de supertest. */
export function cookieDe(setCookie: unknown, nombre: string): string | undefined {
  const lista = Array.isArray(setCookie) ? (setCookie as string[]) : [];
  const linea = lista.find((c) => c.startsWith(`${nombre}=`));
  return linea?.split(';')[0]?.slice(nombre.length + 1);
}

/**
 * Deja un servidor de correo guardado y probado, como si el ADMIN lo hubiera configurado en
 * el panel: el registro y la recuperacion van con codigo. `false` lo deja sin probar.
 */
export async function activarCorreo(activo = true): Promise<void> {
  const datos = {
    smtpHost: 'smtp.pruebas.invalid',
    smtpPuerto: 587,
    smtpSeguro: false,
    smtpUsuario: 'convoca@pruebas.invalid',
    smtpPasswordCifrada: cifrar('clave-de-aplicacion'),
    smtpRemitente: 'Convoca <convoca@pruebas.invalid>',
    correoProbadoEn: activo ? new Date() : null,
  };
  await prisma.configuracion.upsert({
    where: { id: 1 },
    create: { id: 1, ...datos },
    update: datos,
  });
}
