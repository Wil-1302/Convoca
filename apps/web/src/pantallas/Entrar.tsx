import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type Login } from '@convoca/compartido';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import type { z } from 'zod';
import { Logo } from '../layout/Logo';
import { useSesion } from '../session/useSesion';
import { Boton } from '../ui/Boton';
import { Campo, EntradaTexto } from '../ui/Campos';
import { ErrorEnLinea } from '../ui/MensajeError';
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
    <div className="grid min-h-dvh md:grid-cols-[1fr_1.1fr]">
      <section className="relative hidden overflow-hidden border-r border-tinta/12 bg-tinta p-10 text-superficie md:flex md:flex-col">
        <Logo className="text-superficie [&_span]:text-superficie [&_svg]:text-superficie" />
        <div className="mt-auto max-w-md">
          <h1 className="text-[40px] leading-[1.1]">
            Hackatones, congresos y tus permisos, en un solo lugar.
          </h1>
          <p className="mt-4 text-superficie/75">
            Encuentra convocatorias, pide permiso para participar y sigue cada firma sin ir de
            oficina en oficina.
          </p>
        </div>
        <SelloConstancia
          codigo="EIS · UNDAC"
          fecha={null}
          className="absolute -right-6 -bottom-6 size-56 text-superficie/15"
        />
      </section>

      <section className="flex flex-col px-5 py-8 sm:px-10">
        <Logo className="md:hidden" />
        <div className="mx-auto my-auto w-full max-w-sm py-10">
          <h2 className="text-[28px]">Entra a Convoca</h2>
          <p className="mt-1 text-tinta/70">Usa tu correo institucional.</p>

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
                    className="absolute top-0 right-0 inline-flex size-11 items-center justify-center text-tinta/70 hover:text-tinta"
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
            <ErrorEnLinea error={error} />
            <Boton type="submit" variante="principal" icono={LogIn} ancho disabled={isSubmitting}>
              {isSubmitting ? 'Entrando…' : 'Entrar'}
            </Boton>
          </form>

          {import.meta.env.DEV && (
            <p className="mt-8 rounded-control border border-dashed border-tinta/20 p-3 text-[13px] text-tinta/70">
              Desarrollo: entra como <code className="font-medium">estudiante@convoca.test</code>,{' '}
              <code className="font-medium">tutor@convoca.test</code> o{' '}
              <code className="font-medium">director@convoca.test</code> con la contraseña{' '}
              <code className="font-medium">Convoca2026!</code>
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
