export {
  CODIGO_CORREO,
  MENSAJE_FUERA_DEL_PADRON,
  cambiarContrasenaSchema,
  completarRegistroSchema,
  pedirCodigoSchema,
  verificarCodigoSchema,
  type CodigoEnviado,
  type CompletarRegistro,
  type DatosDelPadron,
} from '@convoca/compartido';

export interface PedirCodigo {
  correo: string;
}

export interface VerificarCodigo {
  correo: string;
  codigo: string;
}

export interface CambiarContrasena extends VerificarCodigo {
  password: string;
}
