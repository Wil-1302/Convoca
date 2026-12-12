import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type Login } from '@convoca/compartido';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import type { z } from 'zod';
import { ESCUELA } from '@convoca/compartido';
import { motion } from 'motion/react';
import { Fondo } from '../layout/Fondo';
import { Logos } from '../layout/Marca';
import { Pie } from '../layout/Pie';
import { useSesion } from '../session/useSesion';
import { Boton } from '../ui/Boton';
import { Campo, EntradaTexto } from '../ui/Campos';
import { ErrorEnLinea } from '../ui/MensajeError';
import { variantesElemento, variantesLista, variantesPagina } from '../ui/movimiento';
import { SelloConstancia } from '../ui/SelloConstancia';

/** Solo rutas internas: nunca redirigir fuera de Convoca despues de entrar. */
function destinoSeguro(volver: string | null): string {
  return volver?.startsWith('/') && !volver.startsWith('//') ? volver : '/';
}

export function Entrar() {
  const { usuario, iniciar } = useSesion();
  const navegar = useNavigate();
  const [parametros] = useSearchParams();
  const destino = destinoSeguro(parametros.get('volver'));
  const [verClave, setVerClave] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof loginSchema>, unknown, Login>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  if (usuario) return <Navigate to={destino} replace />;

  const enviar = handleSubmit(async (datos) => {
    setError(null);
    try {
      await iniciar(datos);
      void navegar(destino, { replace: true });
    } catch (e) {
      setError(e);
    }
  });

  return (
    <div className="relative flex min-h-dvh flex-col">
      <Fondo />
      <div className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-8 px-4 py-6 sm:px-8 md:grid-cols-[1.15fr_1fr] md:gap-12 md:py-10">
        <motion.section
          className="flex flex-col gap-5 md:gap-8"
          variants={variantesLista}
          initial="oculto"
          animate="visible"
        >
          <motion.div variants={variantesElemento} className="flex items-center gap-4">
            <Logos alto={52} />
            <p className="flex flex-col font-cifra text-[11px] leading-snug tracking-[0.08em] text-texto-2 uppercase">
              <span>{ESCUELA.siglaUniversidad}</span>
              <span>{ESCUELA.sigla}</span>
            </p>
            <SelloConstancia
              codigo="CONVOCA · EFPISC"
              fecha={null}
              decorativo
              className="ml-auto hidden size-28 lg:block"
            />
          </motion.div>
          <motion.div variants={variantesElemento} className="flex flex-col gap-3">
            <h1 className="text-[44px] leading-none tracking-[-0.03em] sm:text-[64px]">Convoca</h1>
            <p className="max-w-md text-[17px] text-texto-2">
              Hackatones, congresos y tus permisos para participar, en un solo lugar. Sigue cada
              firma sin ir de oficina en oficina.
            </p>
          </motion.div>
          <motion.ol
            variants={variantesElemento}
            className="hidden max-w-md flex-col gap-2 border-l border-borde-fuerte pl-4 md:flex"
          >
            {[
              'La cartelera de convocatorias de la escuela',
              'Permisos en línea, con su cadena de firmas',
              'Cada paso a la vista, hasta el sello',
            ].map((texto, i) => (
              <li key={texto} className="flex gap-3 text-[14px] text-texto-2">
                <span className="font-cifra text-acento">{String(i + 1).padStart(2, '0')}</span>
                {texto}
              </li>
            ))}
          </motion.ol>
          <motion.p
            variants={variantesElemento}
            className="hidden max-w-md text-[13px] text-texto-2 md:block"
          >
            {ESCUELA.nombre} · {ESCUELA.universidad}
          </motion.p>
        </motion.section>

        <motion.section
          {...variantesPagina}
          aria-labelledby="titulo-entrar"
          className="w-full rounded-tarjeta border border-borde-fuerte bg-elevada p-5 sm:p-8 md:max-w-md md:justify-self-end"
        >
          <p className="font-cifra text-[11px] tracking-[0.08em] text-texto-2 uppercase">Acceso</p>
          <h2 id="titulo-entrar" className="mt-1 text-[28px]">
            Entra a Convoca
          </h2>
          <p className="mt-1 text-texto-2">Usa tu correo institucional.</p>

          <form onSubmit={(e) => void enviar(e)} className="mt-6 flex flex-col gap-4" noValidate>
            <Campo etiqueta="Correo" obligatorio error={errors.email && 'Escribe tu correo'}>
              {({ id, describedBy, invalido }) => (
                <EntradaTexto
                  id={id}
                  type="email"
                  autoComplete="username"
                  inputMode="email"
                  placeholder="nombre@undac.edu.pe"
                  aria-describedby={describedBy}
                  invalido={invalido}
                  {...register('email')}
                />
              )}
            </Campo>
            <Campo
              etiqueta="Contraseña"
              obligatorio
              error={errors.password && 'Escribe tu contraseña'}
            >
              {({ id, describedBy, invalido }) => (
                <div className="relative">
                  <EntradaTexto
                    id={id}
                    type={verClave ? 'text' : 'password'}
                    autoComplete="current-password"
                    aria-describedby={describedBy}
                    invalido={invalido}
                    className="pr-12"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setVerClave((v) => !v);
                    }}
                    aria-label={verClave ? 'Ocultar la contraseña' : 'Mostrar la contraseña'}
                    className="absolute top-0 right-0 inline-flex size-11 items-center justify-center text-texto-2 hover:text-texto"
                  >
                    {verClave ? (
                      <EyeOff aria-hidden className="size-5" />
                    ) : (
                      <Eye aria-hidden className="size-5" />
                    )}
                  </button>
                </div>
              )}
            </Campo>
            <Link
              to="/recuperar"
              className="-mt-2 inline-flex min-h-11 w-fit items-center text-[14px] text-texto-2 underline underline-offset-4 hover:text-texto"
            >
              Olvidé mi contraseña
            </Link>
            <ErrorEnLinea error={error} />
            <Boton type="submit" variante="principal" icono={LogIn} ancho disabled={isSubmitting}>
              {isSubmitting ? 'Entrando…' : 'Entrar'}
            </Boton>
          </form>

          <p className="mt-5 border-t border-borde pt-4 text-[14px] text-texto-2">
            ¿Eres estudiante de la EFPISC y aún no tienes cuenta?{' '}
            <Link to="/registro" className="font-medium text-texto underline underline-offset-4">
              Crea tu cuenta
            </Link>
          </p>

          {import.meta.env.DEV && (
            <p className="mt-6 rounded-control border border-dashed border-borde-fuerte p-3 text-[13px] text-texto-2">
              Desarrollo: entra como <code className="font-medium">admin@convoca.test</code>,{' '}
              <code className="font-medium">tutor@convoca.test</code> o{' '}
              <code className="font-medium">director@convoca.test</code> con la contraseña{' '}
              <code className="font-medium">Convoca2026!</code>. Los estudiantes crean su cuenta
              desde el padrón (el código sale en la consola de la API).
            </p>
          )}
        </motion.section>
      </div>
      <Pie className="mx-auto w-full max-w-6xl px-4 pb-6 sm:px-8" />
    </div>
  );
}
