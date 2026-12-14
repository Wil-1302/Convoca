import { House, RotateCw } from 'lucide-react';
import { Component, type ReactNode } from 'react';
import { Boton } from '../ui/Boton';
import { clasesBoton } from '../ui/clases';
import { PaginaAviso } from '../ui/PaginaAviso';
import { esFallaDeDescarga } from '../utils/errores';

/** La pagina que reemplaza a una pantalla que se rompio. */
export function PaginaError({ error, completa = false }: { error: unknown; completa?: boolean }) {
  const recargar = (
    <Boton
      variante="principal"
      icono={RotateCw}
      onClick={() => {
        window.location.reload();
      }}
    >
      Volver a intentar
    </Boton>
  );
  // Un enlace de verdad (no del router): recarga la app desde cero.
  const inicio = (
    <a href="/" className={clasesBoton({})}>
      <House aria-hidden className="size-[18px]" />
      Ir al inicio
    </a>
  );
  if (esFallaDeDescarga(error)) {
    return (
      <PaginaAviso
        ilustracion="senal"
        rotulo="Sin señal"
        titulo="No pudimos cargar esta pantalla"
        completa={completa}
        acciones={
          <>
            {recargar}
            {inicio}
          </>
        }
      >
        Parece que se cortó la conexión. Cuando vuelva la señal, intenta otra vez: lo que ya
        guardaste sigue ahí.
      </PaginaAviso>
    );
  }
  return (
    <PaginaAviso
      ilustracion="castillete"
      rotulo="Error · Se trabó"
      titulo="Algo se trabó de nuestro lado"
      completa={completa}
      acciones={
        <>
          {recargar}
          {inicio}
        </>
      }
    >
      No es tu culpa. Vuelve a intentar; si pasa otra vez, avísale a la escuela qué estabas
      haciendo.
    </PaginaAviso>
  );
}

/**
 * Atrapa lo que se rompe al dibujar una pantalla (o al bajar su JS) y muestra PaginaError en
 * vez de dejarla en blanco. `reiniciarCon` (la ruta) la vuelve a intentar al navegar.
 */
export class LimiteDeError extends Component<
  { children: ReactNode; completa?: boolean; reiniciarCon?: string },
  { error: unknown; clave: string | undefined }
> {
  override state: { error: unknown; clave: string | undefined } = {
    error: null,
    clave: this.props.reiniciarCon,
  };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  static getDerivedStateFromProps(
    props: { reiniciarCon?: string },
    state: { error: unknown; clave: string | undefined },
  ) {
    return props.reiniciarCon !== state.clave ? { error: null, clave: props.reiniciarCon } : null;
  }

  override render() {
    if (this.state.error !== null) {
      return <PaginaError error={this.state.error} completa={this.props.completa ?? false} />;
    }
    return this.props.children;
  }
}
