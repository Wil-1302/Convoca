import type { CodigoEnviado, DatosDelPadron, TipoPadron } from '@convoca/compartido';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { etapaDelEnlace } from './cuentas/enlace';
import { cuentas } from '../api/endpoints';
import { useSesion } from '../session/useSesion';
import { useAjustes } from '../api/consultas';
import { CerradoEnDemo } from './cuentas/CerradoEnDemo';
import { CuentaPendiente } from './cuentas/CuentaPendiente';
import { MarcoAcceso } from './cuentas/MarcoAcceso';
import { PasoCodigo, PasoCorreo, PasoCuenta } from './cuentas/PasosCuenta';

const PASOS = ['Tu correo', 'El código', 'Tu cuenta'] as const;
const PASOS_SIN_CORREO = ['Tu correo', 'Tu cuenta', 'Aprobación'] as const;

type Etapa =
  | { paso: 0 }
  // enviado null: se llego por el boton del correo que ya trae el codigo.
  | { paso: 1; correo: string; enviado: CodigoEnviado | null }
  | { paso: 2; correo: string; codigo: string; datos: DatosDelPadron };

/** Sin correo configurado: no hay codigo y la cuenta espera la aprobacion del admin. */
type EtapaSinCorreo =
  { paso: 0 } | { paso: 1; correo: string; tipo: TipoPadron } | { paso: 2; correo: string };

/**
 * /registro: solo para estudiantes del padron, con su correo institucional. 1) el correo,
 * 2) el codigo que llega a ese buzon (prueba que es suyo), 3) contrasena y perfil; el nombre
 * viene del padron. Al terminar entra directo a su Inicio. El boton de los correos trae
 * ?correo= (y &paso=codigo si el correo lleva el codigo): abre con eso puesto.
 * Sin correo configurado (ajustes.correo false) no hay codigo: la cuenta se pide y queda
 * pendiente hasta que un ADMIN la apruebe.
 */
export function Registro() {
  const ajustes = useAjustes().data;
  const demo = ajustes?.demo === true;
  const sinCorreo = ajustes?.correo === false;
  const { usuario, adoptar } = useSesion();
  const navegar = useNavigate();
  const [parametros] = useSearchParams();
  const [enlace] = useState(() => etapaDelEnlace(parametros));
  const [etapa, setEtapa] = useState<Etapa>(
    enlace.conCodigo ? { paso: 1, correo: enlace.correo, enviado: null } : { paso: 0 },
  );

  if (usuario) return <Navigate to="/" replace />;
  if (sinCorreo && !demo) return <RegistroSinCorreo correoInicial={enlace.correo} />;
  if (demo) {
    return (
      <MarcoAcceso
        antetitulo="Estudiantes y docentes de la escuela"
        titulo="Crea tu cuenta"
        bajada="Con tu correo institucional. Solo para estudiantes y docentes del padrón de la EFPISC."
      >
        <CerradoEnDemo que="registro" />
      </MarcoAcceso>
    );
  }

  return (
    <MarcoAcceso
      antetitulo="Estudiantes y docentes de la escuela"
      titulo="Crea tu cuenta"
      bajada="Con tu correo institucional. Solo para estudiantes y docentes del padrón de la EFPISC."
      pasos={PASOS}
      actual={etapa.paso}
      pie={PIE}
    >
      {etapa.paso === 0 && (
        <PasoCorreo
          ayuda="El de la UNDAC: inicial de tu nombre, tu apellido paterno y la inicial del materno."
          boton="Enviarme un código"
          correoInicial={enlace.correo}
          onEnviar={async (correo) => {
            const enviado = await cuentas.codigoRegistro(correo);
            setEtapa({ paso: 1, correo, enviado });
          }}
        />
      )}
      {etapa.paso === 1 && (
        <PasoCodigo
          correo={etapa.correo}
          enviado={etapa.enviado}
          onVerificar={async (codigo) => {
            const datos = await cuentas.verificarRegistro(etapa.correo, codigo);
            setEtapa({ paso: 2, correo: etapa.correo, codigo, datos });
          }}
          onReenviar={async () => {
            const enviado = await cuentas.codigoRegistro(etapa.correo);
            setEtapa({ ...etapa, enviado });
          }}
          onCambiarCorreo={() => {
            setEtapa({ paso: 0 });
          }}
        />
      )}
      {etapa.paso === 2 && (
        <PasoCuenta
          datos={etapa.datos}
          onCrear={async (perfil) => {
            const sesion = await cuentas.registrar({
              correo: etapa.correo,
              codigo: etapa.codigo,
              ...perfil,
            });
            adoptar(sesion);
            void navegar('/', { replace: true });
          }}
        />
      )}
    </MarcoAcceso>
  );
}

const PIE = (
  <>
    <p>
      ¿Ya tienes cuenta?{' '}
      <Link to="/entrar" className="font-medium text-texto underline underline-offset-4">
        Entra
      </Link>
    </p>
    <p>Personal administrativo: tu cuenta la crea la administración.</p>
  </>
);

function RegistroSinCorreo({ correoInicial }: { correoInicial: string }) {
  const [etapa, setEtapa] = useState<EtapaSinCorreo>({ paso: 0 });
  return (
    <MarcoAcceso
      antetitulo="Estudiantes y docentes de la escuela"
      titulo={etapa.paso === 2 ? 'Cuenta pedida' : 'Crea tu cuenta'}
      bajada="Con tu correo institucional. Solo para estudiantes y docentes del padrón de la EFPISC."
      pasos={PASOS_SIN_CORREO}
      actual={etapa.paso}
      pie={PIE}
    >
      {etapa.paso === 0 && (
        <PasoCorreo
          ayuda="El de la UNDAC: inicial de tu nombre, tu apellido paterno y la inicial del materno."
          boton="Continuar"
          correoInicial={correoInicial}
          onEnviar={async (correo) => {
            const { tipo } = await cuentas.verificarSinCorreo(correo);
            setEtapa({ paso: 1, correo, tipo });
          }}
        />
      )}
      {etapa.paso === 1 && (
        <PasoCuenta
          datos={{ correo: etapa.correo, tipo: etapa.tipo }}
          onCrear={async (perfil) => {
            await cuentas.solicitar({ correo: etapa.correo, ...perfil });
            setEtapa({ paso: 2, correo: etapa.correo });
          }}
        />
      )}
      {etapa.paso === 2 && <CuentaPendiente correo={etapa.correo} />}
    </MarcoAcceso>
  );
}
