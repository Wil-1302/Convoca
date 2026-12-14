import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Login, PerfilUsuario, RolUsuario } from '@convoca/compartido';
import { alPerderSesion, fijarAccessToken, recuperarSesion } from '../api/cliente';
import { auth } from '../api/endpoints';
import { SesionContext } from './contexto';

/**
 * Sesion de la web. Al cargar intenta renovar con la cookie de refresh; el access token
 * queda en memoria (api/cliente.ts). Cerrar sesion o perderla borra la cache de datos.
 */
export function SesionProveedor({ children }: { children: ReactNode }) {
  const cliente = useQueryClient();
  const [usuario, setUsuario] = useState<PerfilUsuario | null>(null);
  const [cargando, setCargando] = useState(true);

  const perder = useCallback(() => {
    fijarAccessToken(null);
    setUsuario(null);
    cliente.clear();
  }, [cliente]);

  useEffect(() => {
    alPerderSesion(perder);
    let vigente = true;
    // La renovacion trae el perfil: una sola peticion al abrir (si no lo trae, se pide).
    void recuperarSesion()
      .then((perfil) => perfil ?? auth.yo())
      .then((perfil) => {
        if (vigente) setUsuario(perfil);
      })
      .catch(() => {
        if (vigente) {
          fijarAccessToken(null);
          setUsuario(null);
        }
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => {
      vigente = false;
      alPerderSesion(() => undefined);
    };
  }, [perder]);

  const iniciar = useCallback(async (credenciales: Login) => {
    const resultado = await auth.login(credenciales);
    fijarAccessToken(resultado.accessToken);
    setUsuario(resultado.usuario);
  }, []);

  const adoptar = useCallback((sesion: { accessToken: string; usuario: PerfilUsuario }) => {
    fijarAccessToken(sesion.accessToken);
    setUsuario(sesion.usuario);
  }, []);

  const cerrar = useCallback(async () => {
    try {
      await auth.logout();
    } finally {
      perder();
    }
  }, [perder]);

  const tieneRol = useCallback(
    (...roles: RolUsuario[]) => usuario?.roles.some((r) => roles.includes(r.rol)) ?? false,
    [usuario],
  );

  const valor = useMemo(
    () => ({ usuario, cargando, iniciar, adoptar, cerrar, tieneRol }),
    [usuario, cargando, iniciar, adoptar, cerrar, tieneRol],
  );
  return <SesionContext.Provider value={valor}>{children}</SesionContext.Provider>;
}
