import { z } from 'zod';
import type { listarUsuariosSchema } from '@convoca/compartido';

export type { PersonaBuscada } from '@convoca/compartido';

/**
 * DOCENTE: quienes pueden ser docente responsable (rol DOCENTE o TUTOR vigente).
 * ESTUDIANTE: companeros para agregar a un tramite grupal; exige al menos 2 letras de
 * busqueda, para no listar a todo el alumnado.
 */
export const buscarUsuariosQuerySchema = z
  .object({
    rol: z.enum(['DOCENTE', 'ESTUDIANTE']),
    q: z.string().trim().max(60).optional(),
  })
  .refine((c) => c.rol !== 'ESTUDIANTE' || (c.q?.length ?? 0) >= 2, {
    path: ['q'],
    error: 'Escribe al menos 2 letras del nombre o el codigo',
  });

export type BuscarUsuariosQuery = z.infer<typeof buscarUsuariosQuerySchema>;

export {
  crearPersonalSchema,
  editarUsuarioSchema,
  listarUsuariosSchema,
  restablecerContrasenaSchema,
  type CuentaPendiente,
  type CrearPersonal,
  type EditarUsuario,
  type PersonalCreado,
  type RestablecerContrasena,
  type UsuarioAdmin,
} from '@convoca/compartido';

export const idUsuarioParamsSchema = z.object({ id: z.coerce.number().int().positive() });

export type ListarUsuariosQuery = z.output<typeof listarUsuariosSchema>;
