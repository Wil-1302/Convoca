import { useCorreo, useGuardarCorreo } from '../api/consultas';
import { useSesion } from '../session/useSesion';
import { Encabezado } from '../ui/Encabezado';
import { Cargando, EsqueletoFila } from '../ui/Esqueleto';
import { MensajeError } from '../ui/MensajeError';
import { Panel } from '../ui/Panel';
import { Vacio } from '../ui/Vacio';
import {
  EstadoCorreo,
  FormularioContacto,
  FormularioCorreo,
  PruebaCorreo,
  QueCambiaConCorreo,
} from './correo/PiezasCorreo';

/**
 * /admin/correo (ADMIN): el servidor que envia los codigos de registro y de «Olvidé mi
 * contraseña», con su correo de prueba, y el contacto del agregador. La contrasena de
 * aplicacion se guarda cifrada y nunca vuelve al navegador.
 */
export function Correo() {
  const { usuario, tieneRol } = useSesion();
  const esAdmin = tieneRol('ADMIN');
  const correo = useCorreo();
  const guardar = useGuardarCorreo();

  if (!esAdmin) {
    return (
      <Vacio ilustracion="acceso" titulo="Esta pantalla es de la administración">
        Aquí se configura el correo que envía los códigos.
      </Vacio>
    );
  }

  return (
    <>
      <Encabezado
        antetitulo="Administración"
        titulo="Correo"
        bajada="El correo que envía los códigos para crear la cuenta y cambiar la contraseña."
      />
      {correo.isPending ? (
        <Cargando etiqueta="Cargando el correo">
          <div className="flex flex-col gap-2">
            <EsqueletoFila />
            <EsqueletoFila />
          </div>
        </Cargando>
      ) : correo.isError ? (
        <MensajeError error={correo.error} onReintentar={() => void correo.refetch()} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <Panel
            id="correo-servidor"
            titulo="Servidor de correo"
            accion={<EstadoCorreo configuracion={correo.data} />}
          >
            <div className="flex flex-col gap-4">
              <QueCambiaConCorreo activo={correo.data.activo} />
              <FormularioCorreo
                configuracion={correo.data}
                onGuardar={async (datos) => {
                  await guardar.mutateAsync({ que: 'guardar', datos });
                }}
              />
            </div>
          </Panel>
          <div className="flex flex-col gap-4">
            <Panel id="correo-prueba" titulo="Correo de prueba">
              {correo.data.host && correo.data.tieneContrasena ? (
                <PruebaCorreo
                  paraInicial={correo.data.usuario ?? usuario?.email ?? ''}
                  onProbar={async (para) => {
                    await guardar.mutateAsync({ que: 'probar', para });
                  }}
                />
              ) : (
                <p className="text-[14px] text-texto-2">
                  Guarda primero los datos del servidor; después envía la prueba.
                </p>
              )}
            </Panel>
            <Panel id="correo-agregador" titulo="Agregador">
              <FormularioContacto
                contacto={correo.data.contactoAgregador}
                onGuardar={async (contacto) => {
                  await guardar.mutateAsync({ que: 'contacto', contacto });
                }}
              />
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}
