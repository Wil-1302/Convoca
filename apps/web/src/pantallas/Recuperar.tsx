import type { CodigoEnviado } from '@convoca/compartido';
import { LogIn } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { etapaDelEnlace } from './cuentas/enlace';
import { cuentas } from '../api/endpoints';
import { BotonEnlace } from '../ui/Boton';
import { Vacio } from '../ui/Vacio';
import { useAjustes } from '../api/consultas';
import { CerradoEnDemo } from './cuentas/CerradoEnDemo';
import { RecuperarSinCorreo } from './cuentas/CuentaPendiente';
import { MarcoAcceso } from './cuentas/MarcoAcceso';
import { PasoCorreo, PasoNuevaClave } from './cuentas/PasosCuenta';

const PASOS = ['Tu correo', 'Contraseña nueva'] as const;

type Etapa =
  | { paso: 0 }
  // enviado null: «Ya tengo un código» (llego antes, p. ej. por el boton del correo).
  | { paso: 1; correo: string; enviado: CodigoEnviado | null }
  | { paso: 2 };

/**
 * /recuperar ("Olvidé mi contraseña"), para cualquier cuenta: el codigo llega al correo y con
 * el se elige una contrasena nueva. Las sesiones abiertas se cierran. La respuesta al pedir
 * el codigo es la misma tenga o no cuenta ese correo. Tambien es donde el personal elige su
 * contrasena con un codigo que ya tiene («Ya tengo un código»).
 */
export function Recuperar() {
  const ajustes = useAjustes().data;
  const demo = ajustes?.demo === true;
  const sinCorreo = ajustes?.correo === false;
  // El boton del correo de recuperacion trae ?correo=...&paso=codigo.
  const [parametros] = useSearchParams();
  const [enlace] = useState(() => etapaDelEnlace(parametros));
  const [etapa, setEtapa] = useState<Etapa>(
    enlace.conCodigo ? { paso: 1, correo: enlace.correo, enviado: null } : { paso: 0 },
  );

  if (demo) {
    return (
      <MarcoAcceso
        antetitulo="Acceso"
        titulo="Olvidé mi contraseña"
        bajada="Te enviamos un código a tu correo y eliges una contraseña nueva."
      >
        <CerradoEnDemo que="recuperacion" />
      </MarcoAcceso>
    );
  }

  if (sinCorreo) {
    return (
      <MarcoAcceso antetitulo="Acceso" titulo="Olvidé mi contraseña">
        <RecuperarSinCorreo />
      </MarcoAcceso>
    );
  }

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
          correoInicial={enlace.correo}
          onEnviar={async (correo) => {
            const enviado = await cuentas.codigoRecuperacion(correo);
            setEtapa({ paso: 1, correo, enviado });
          }}
          onTengoCodigo={(correo) => {
            setEtapa({ paso: 1, correo, enviado: null });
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
