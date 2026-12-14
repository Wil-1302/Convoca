import { ROL_DE_PERSONA } from '@convoca/compartido';
import { useState } from 'react';
import { auth } from '../api/endpoints';
import { useSesion } from '../session/useSesion';
import { ChipRol } from '../ui/ChipsCuenta';
import { Encabezado } from '../ui/Encabezado';
import { Panel } from '../ui/Panel';
import { FormularioMiContrasena } from './cuentas/MiContrasena';

/**
 * /mi-cuenta: los datos de tu cuenta y «Cambiar mi contraseña» (cualquier cuenta). Al
 * cambiarla se cierran tus otras sesiones; esta sigue abierta.
 */
export function MiCuenta() {
  const { usuario, adoptar } = useSesion();
  const [listo, setListo] = useState(false);
  if (!usuario) return null;
  return (
    <>
      <Encabezado
        antetitulo="Tu acceso"
        titulo="Mi cuenta"
        bajada="Tus datos vienen del padrón o de la administración: si algo está mal, pide que lo corrijan."
      />
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel titulo="Tus datos" id="mi-cuenta-datos">
          <dl className="flex flex-col gap-3 text-[15px]">
            <div>
              <dt className="text-[13px] text-texto-2">Nombre</dt>
              <dd className="font-medium">
                {usuario.nombres} {usuario.apellidos}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-texto-2">Correo</dt>
              <dd className="font-cifra break-all">{usuario.email}</dd>
            </div>
            {usuario.ciclo !== null && (
              <div>
                <dt className="text-[13px] text-texto-2">Semestre</dt>
                <dd>{usuario.ciclo}.º semestre</dd>
              </div>
            )}
            <div>
              <dt className="text-[13px] text-texto-2">
                {usuario.roles.length === 1 ? 'Rol' : 'Roles'}
              </dt>
              <dd className="mt-1 flex flex-wrap gap-2">
                {[...new Set(usuario.roles.map((r) => r.rol))].map((rol) => (
                  <ChipRol key={rol} rol={rol} />
                ))}
                <span className="sr-only">
                  {usuario.roles.map((r) => ROL_DE_PERSONA[r.rol]).join(', ')}
                </span>
              </dd>
            </div>
          </dl>
        </Panel>
        <Panel titulo="Cambiar mi contraseña" id="mi-cuenta-contrasena">
          <div className="flex flex-col gap-4">
            {listo && (
              <p
                role="status"
                className="rounded-control border border-aprobado/40 bg-aprobado/10 p-3 text-[14px]"
              >
                Listo: cambiaste tu contraseña. Cerramos tu sesión en los demás dispositivos.
              </p>
            )}
            <FormularioMiContrasena
              onCambiar={async ({ actual, nueva }) => {
                setListo(false);
                adoptar(await auth.cambiarContrasena(actual, nueva));
                setListo(true);
              }}
            />
          </div>
        </Panel>
      </div>
    </>
  );
}
