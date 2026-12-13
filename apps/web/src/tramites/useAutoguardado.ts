import type { EditarSolicitud } from '@convoca/compartido';
import { useCallback, useEffect, useRef, useState } from 'react';
import { esFallaDeRed } from '../api/cliente';
import type { FaseGuardado } from '../ui/EstadoGuardado';

/** Junta dos cambios: `datos` se mezcla (como el PATCH de la API); el resto, el ultimo gana. */
function juntar(a: EditarSolicitud | null, b: EditarSolicitud): EditarSolicitud {
  if (!a) return b;
  return {
    ...a,
    ...b,
    ...(a.datos || b.datos ? { datos: { ...a.datos, ...b.datos } } : {}),
  };
}

const REINTENTO_MS = 5000;

/**
 * Guardado automatico del borrador con su estado a la vista. Si se cae la conexion, lo que no
 * se pudo guardar queda en cola (mezclado), se dice «Sin conexión» y se reintenta cada 5 s y
 * apenas el navegador avisa que volvio. Un error de la API (un dato invalido) no se encola: se
 * devuelve para mostrarlo en su campo.
 *
 * `guardar` devuelve 'guardado' o 'en-cola'.
 */
export function useAutoguardado(enviar: (cambios: EditarSolicitud) => Promise<unknown>) {
  const [fase, setFase] = useState<FaseGuardado>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'sin-conexion' : 'listo',
  );
  const [guardadoEn, setGuardadoEn] = useState<number | null>(null);
  const cola = useRef<EditarSolicitud | null>(null);
  const enviarRef = useRef(enviar);
  useEffect(() => {
    enviarRef.current = enviar;
  }, [enviar]);
  /** Lo que haya en cola ahora (otro guardado pudo encolar mientras se esperaba). */
  const enCola = () => cola.current;

  const exito = () => {
    setGuardadoEn(Date.now());
    setFase('guardado');
  };

  const vaciarCola = useCallback(async () => {
    const pendiente = cola.current;
    if (!pendiente) return;
    cola.current = null;
    setFase('guardando');
    try {
      await enviarRef.current(pendiente);
      exito();
    } catch (error) {
      // Lo que se encolo y la API rechaza ya no tiene campo donde mostrarse: se descarta.
      if (esFallaDeRed(error)) {
        cola.current = juntar(pendiente, enCola() ?? {});
        setFase('sin-conexion');
      } else exito();
    }
  }, []);

  useEffect(() => {
    if (fase !== 'sin-conexion') return;
    const reintento = window.setInterval(() => {
      if (cola.current) void vaciarCola();
      else if (navigator.onLine) setFase(guardadoEn === null ? 'listo' : 'guardado');
    }, REINTENTO_MS);
    const volvio = () => {
      if (cola.current) void vaciarCola();
      else setFase(guardadoEn === null ? 'listo' : 'guardado');
    };
    window.addEventListener('online', volvio);
    return () => {
      window.clearInterval(reintento);
      window.removeEventListener('online', volvio);
    };
  }, [fase, guardadoEn, vaciarCola]);

  useEffect(() => {
    const seFue = () => {
      setFase('sin-conexion');
    };
    window.addEventListener('offline', seFue);
    return () => {
      window.removeEventListener('offline', seFue);
    };
  }, []);

  const guardar = useCallback(
    async (cambios: EditarSolicitud): Promise<'guardado' | 'en-cola'> => {
      if (cola.current) {
        // Ya hay algo esperando la conexion: va detras, para no pisarlo con un valor viejo.
        cola.current = juntar(cola.current, cambios);
        return 'en-cola';
      }
      setFase('guardando');
      try {
        await enviarRef.current(cambios);
        exito();
        return 'guardado';
      } catch (error) {
        if (esFallaDeRed(error)) {
          cola.current = juntar(cola.current, cambios);
          setFase('sin-conexion');
          return 'en-cola';
        }
        setFase(guardadoEn === null ? 'listo' : 'guardado');
        throw error;
      }
    },
    [guardadoEn],
  );

  return { fase, guardadoEn, guardar, hayCola: () => cola.current !== null, vaciarCola };
}
