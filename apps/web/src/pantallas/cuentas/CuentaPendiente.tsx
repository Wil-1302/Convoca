import { MENSAJE_CUENTA_PENDIENTE } from '@convoca/compartido';
import { BotonEnlace } from '../../ui/Boton';
import { Vacio } from '../../ui/Vacio';

/**
 * Al pedir la cuenta sin correo configurado: queda pendiente hasta que la administracion la
 * apruebe. Despues entra con su correo y la contrasena que eligio.
 */
export function CuentaPendiente({ correo }: { correo: string }) {
  return (
    <Vacio
      ilustracion="sello"
      titulo="Tu cuenta está pendiente de aprobación"
      accion={<BotonEnlace to="/entrar">Ir a entrar</BotonEnlace>}
    >
      <span className="block">{MENSAJE_CUENTA_PENDIENTE.replace(/^.*?\. /, '')}</span>
      <span className="mt-2 block">
        Entrarás con <span className="font-cifra break-all">{correo}</span> y la contraseña que
        elegiste. Si se demora, pregunta en la dirección de la escuela.
      </span>
    </Vacio>
  );
}

/** «Olvidé mi contraseña» sin correo configurado: la restablece la administracion. */
export function RecuperarSinCorreo() {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-texto-2">
        Por ahora no enviamos códigos por correo. Pide a la administración de la escuela que
        restablezca tu contraseña: te dará una temporal y, al entrar, eliges la tuya.
      </p>
      <BotonEnlace to="/entrar">Volver a entrar</BotonEnlace>
    </div>
  );
}
