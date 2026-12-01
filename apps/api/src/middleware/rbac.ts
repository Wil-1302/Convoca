import type { Request, RequestHandler } from 'express';
import type { RolUsuario } from '../generated/prisma/client.js';
import { AppError } from '../lib/app-error.js';
import type { UsuarioAutenticado } from '../modulos/auth/auth.schema.js';
import {
  esAprobadorDeSolicitud,
  esCreadorDeEvento,
  esDocenteDeCurso,
  esDuenoDeSolicitud,
  esMiembroDeEquipo,
} from '../modulos/auth/auth.service.js';

/**
 * Autorizacion. Siempre despues de `autenticar` (sin req.usuario responde 401).
 *
 *   exige('DIRECTOR', 'DECANO')                      basta tener uno de los roles
 *   permite(esDuenoDe(param('id')), esAprobadorDe(param('id')))
 *                                                    basta cumplir una de las reglas
 *
 * Alcance de esAprobadorDe: solo las solicitudes cuyo paso actual pide un rol que el
 * usuario tiene vigente, es decir, las que le toca firmar. Ademas:
 *   - TUTOR y DOCENTE: solo si es el docente responsable de la solicitud.
 *   - DOCENTE: y algun participante es su alumno (matricula activa en un curso suyo).
 * Ningun rol, ni ADMIN, salta las reglas de forma implicita: si un rol debe pasar,
 * se agrega con tieneRol() en la lista de permite().
 */

/** Una regla de acceso; se evalua contra la peticion ya autenticada. */
export type Regla = (req: Request, usuario: UsuarioAutenticado) => Promise<boolean> | boolean;

/** Extrae de la peticion el id del recurso sobre el que se decide. */
export type IdDe = (req: Request) => number;

function usuarioDe(req: Request): UsuarioAutenticado {
  if (!req.usuario) throw AppError.noAutenticado();
  return req.usuario;
}

/** Id entero positivo desde req.params (validado antes con zod en la ruta). */
export function param(nombre: string): IdDe {
  return (req) => {
    const id = Number(req.params[nombre]);
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw AppError.solicitudInvalida(`El parametro "${nombre}" debe ser un id valido`);
    }
    return id;
  };
}

export function exige(...roles: RolUsuario[]): RequestHandler {
  return (req, _res, next) => {
    const usuario = usuarioDe(req);
    if (!roles.some((rol) => usuario.roles.includes(rol))) throw AppError.prohibido();
    next();
  };
}

/** Pasa si se cumple al menos una regla (se evaluan en orden y se corta en la primera). */
export function permite(...reglas: Regla[]): RequestHandler {
  return async (req, _res, next) => {
    const usuario = usuarioDe(req);
    for (const regla of reglas) {
      if (await regla(req, usuario)) {
        next();
        return;
      }
    }
    throw AppError.prohibido();
  };
}

// --- Reglas -------------------------------------------------------------------

export function tieneRol(...roles: RolUsuario[]): Regla {
  return (_req, usuario) => roles.some((rol) => usuario.roles.includes(rol));
}

/** Es el solicitante de la solicitud. */
export function esDuenoDe(solicitud: IdDe): Regla {
  return (req, usuario) => esDuenoDeSolicitud(usuario.id, solicitud(req));
}

/** Le toca firmar el paso actual de la solicitud (ver auth.service.ts). */
export function esAprobadorDe(solicitud: IdDe): Regla {
  return (req, usuario) => esAprobadorDeSolicitud(usuario, solicitud(req));
}

/** Creo el evento. */
export function esCreadorDe(evento: IdDe): Regla {
  return (req, usuario) => esCreadorDeEvento(usuario.id, evento(req));
}

/** Dicta el curso. */
export function esDocenteDe(curso: IdDe): Regla {
  return (req, usuario) => esDocenteDeCurso(usuario.id, curso(req));
}

/** Es lider o miembro activo del equipo. */
export function esMiembroDe(equipo: IdDe): Regla {
  return (req, usuario) => esMiembroDeEquipo(usuario.id, equipo(req));
}
