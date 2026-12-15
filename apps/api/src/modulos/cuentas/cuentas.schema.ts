export {
  CODIGO_CORREO,
  MENSAJE_FUERA_DEL_PADRON,
  cambiarContrasenaSchema,
  completarRegistroSchema,
  pedirCodigoSchema,
  solicitarCuentaSchema,
  verificarCodigoSchema,
  type CodigoEnviado,
  type CompletarRegistro,
  type CuentaSolicitada,
  type DatosDelPadron,
  type SolicitarCuenta,
  type TipoParaRegistro,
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
