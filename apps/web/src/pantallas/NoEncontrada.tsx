import { CalendarDays, House } from 'lucide-react';
import { BotonEnlace } from '../ui/Boton';
import { PaginaAviso } from '../ui/PaginaAviso';

/** La 404: una ruta que no existe dentro de Convoca. */
export function NoEncontrada() {
  return (
    <PaginaAviso
      ilustracion="sendero"
      rotulo="404 · Sin camino"
      titulo="Por aquí no hay nada"
      acciones={
        <>
          <BotonEnlace to="/" variante="principal" icono={House}>
            Ir al inicio
          </BotonEnlace>
          <BotonEnlace to="/cartelera" icono={CalendarDays}>
            Ver la cartelera
          </BotonEnlace>
        </>
      }
    >
      Puede que el enlace esté mal escrito o que la página ya no exista. Vuelve al inicio y sigue
      desde ahí.
    </PaginaAviso>
  );
}
