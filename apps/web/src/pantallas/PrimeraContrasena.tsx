import { auth } from '../api/endpoints';
import { useSesion } from '../session/useSesion';
import { MarcoAcceso } from './cuentas/MarcoAcceso';
import { FormularioMiContrasena } from './cuentas/MiContrasena';

/**
 * Primer ingreso con la contrasena que asigno la administracion: antes de cualquier otra cosa
 * se elige una propia. La API no deja hacer nada mas hasta entonces (DEBE_CAMBIAR_CONTRASENA);
 * al cambiarla, la sesion nueva ya entra a la pantalla que se pidio.
 */
export function PrimeraContrasena() {
  const { usuario, adoptar, cerrar } = useSesion();
  return (
    <MarcoAcceso
      antetitulo="Primer ingreso"
      titulo="Elige tu contraseña"
      bajada={`Hola${usuario ? `, ${usuario.nombres}` : ''}: la contraseña con la que entraste te la dio la administración. Antes de seguir, cámbiala por una que solo tú sepas.`}
      pie={
        <p>
          <button
            type="button"
            onClick={() => void cerrar()}
            className="font-medium text-texto underline underline-offset-4"
          >
            Salir
          </button>
        </p>
      }
    >
      <FormularioMiContrasena
        etiquetaActual="La contraseña que te dieron"
        boton="Guardar y entrar"
        onCambiar={async ({ actual, nueva }) => {
          adoptar(await auth.cambiarContrasena(actual, nueva));
        }}
      />
    </MarcoAcceso>
  );
}
