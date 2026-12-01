import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Login, PerfilUsuario } from '@convoca/compartido';
import { alPerderSesion, api, fijarAccessToken, json, recuperarSesion } from '../services/api';
import { SesionContext } from './contexto';

export function SesionProveedor({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<PerfilUsuario | null>(null);
  const [cargando, setCargando] = useState(true);

  const perder = useCallback(() => {
    fijarAccessToken(null);
    setUsuario(null);
  }, []);

  useEffect(() => {
    alPerderSesion(perder);
    let vigente = true;
    void recuperarSesion()
      .then(() => api<PerfilUsuario>('/auth/yo'))
      .then((perfil) => {
        if (vigente) setUsuario(perfil);
      })
      .catch(() => {
        if (vigente) perder();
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
    const resultado = await api<{ accessToken: string; usuario: PerfilUsuario }>(
      '/auth/login',
      json('POST', credenciales),
    );
    fijarAccessToken(resultado.accessToken);
    setUsuario(resultado.usuario);
  }, []);

  const cerrar = useCallback(async () => {
    await api<{ sesionCerrada: boolean }>('/auth/logout', json('POST'));
    perder();
  }, [perder]);

  const valor = useMemo(
    () => ({ usuario, cargando, iniciar, cerrar }),
    [usuario, cargando, iniciar, cerrar],
  );
  return <SesionContext.Provider value={valor}>{children}</SesionContext.Provider>;
}
