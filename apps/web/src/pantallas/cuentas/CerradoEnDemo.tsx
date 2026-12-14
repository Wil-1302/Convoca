import { BotonEnlace } from '../../ui/Boton';

/** En la demo no se crean cuentas ni se cambian contraseñas: no sale ningún correo. */
export function CerradoEnDemo({ que }: { que: 'registro' | 'recuperacion' }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-texto-2">
        {que === 'registro'
          ? 'En la demo no se crean cuentas: entra con una de las cuentas de prueba.'
          : 'En la demo no se cambian contraseñas: pide la de las cuentas de prueba a quien te compartió la demo.'}
      </p>
      <BotonEnlace to="/entrar">Ir a entrar</BotonEnlace>
    </div>
  );
}
