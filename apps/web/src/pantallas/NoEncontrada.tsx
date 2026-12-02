import { BotonEnlace } from '../ui/Boton';
import { Vacio } from '../ui/Vacio';

export function NoEncontrada() {
  return (
    <Vacio
      ilustracion="lupa"
      titulo="Esta página no existe"
      accion={<BotonEnlace to="/">Volver a la cartelera</BotonEnlace>}
    >
      Puede que el enlace esté mal escrito o que la página se haya movido.
    </Vacio>
  );
}
