import type { CodigoEnviado } from '@convoca/compartido';
import { LogIn } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { cuentas } from '../api/endpoints';
import { BotonEnlace } from '../ui/Boton';
import { Vacio } from '../ui/Vacio';
import { MarcoAcceso } from './cuentas/MarcoAcceso';
import { PasoCorreo, PasoNuevaClave } from './cuentas/PasosCuenta';

const PASOS = ['Tu correo', 'Contraseña nueva'] as const;

type Etapa = { paso: 0 } | { paso: 1; correo: string; enviado: CodigoEnviado } | { paso: 2 };

/**
 * /recuperar ("Olvidé mi contraseña"), para cualquier cuenta: el codigo llega al correo y con
 * el se elige una contrasena nueva. Las sesiones abiertas se cierran. La respuesta al pedir
 * el codigo es la misma tenga o no cuenta ese correo.
 */
export function Recuperar() {
  const [etapa, setEtapa] = useState<Etapa>({ paso: 0 });

  return (
    <MarcoAcceso
      antetitulo="Acceso"
      titulo="Olvidé mi contraseña"
      bajada="Te enviamos un código a tu correo y eliges una contraseña nueva."
      pasos={PASOS}
      actual={etapa.paso === 2 ? 2 : etapa.paso}
      pie={
        <p>
          <Link to="/entrar" className="font-medium text-texto underline underline-offset-4">
            Volver a entrar
          </Link>
        </p>
      }
    >
      {etapa.paso === 0 && (
        <PasoCorreo
          ayuda="El correo con el que entras a Convoca."
          boton="Enviarme un código"
          onEnviar={async (correo) => {
            const enviado = await cuentas.codigoRecuperacion(correo);
            setEtapa({ paso: 1, correo, enviado });
          }}
        />
      )}
      {etapa.paso === 1 && (
        <PasoNuevaClave
          correo={etapa.correo}
          enviado={etapa.enviado}
          onCambiar={async (codigo, password) => {
            await cuentas.recuperar(etapa.correo, codigo, password);
            setEtapa({ paso: 2 });
          }}
          onReenviar={async () => {
            const enviado = await cuentas.codigoRecuperacion(etapa.correo);
            setEtapa({ ...etapa, enviado });
          }}
          onCambiarCorreo={() => {
            setEtapa({ paso: 0 });
          }}
        />
      )}
      {etapa.paso === 2 && (
        <Vacio
          ilustracion="sello"
          titulo="Tu contraseña cambió"
          accion={
            <BotonEnlace to="/entrar" variante="principal" icono={LogIn}>
              Entrar
            </BotonEnlace>
          }
        >
          Por seguridad cerramos tus sesiones abiertas. Entra con la contraseña nueva.
        </Vacio>
      )}
    </MarcoAcceso>
  );
}
