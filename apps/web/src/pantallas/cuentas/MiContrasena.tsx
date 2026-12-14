import { zodResolver } from '@hookform/resolvers/zod';
import { MINIMO_CONTRASENA, cambiarMiContrasenaSchema } from '@convoca/compartido';
import { KeyRound } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Boton } from '../../ui/Boton';
import { Campo } from '../../ui/Campos';
import { EntradaClave } from '../../ui/EntradaClave';
import { ErrorEnLinea } from '../../ui/MensajeError';

const esquema = cambiarMiContrasenaSchema
  .and(z.object({ repetir: z.string() }))
  .refine((d) => d.nueva === d.repetir, {
    path: ['repetir'],
    error: 'Las contraseñas no coinciden',
  });

/**
 * «Cambiar mi contraseña» con sesion: la actual (o la que te asigno la administracion) y la
 * nueva dos veces. Sirve en «Mi cuenta» y en el primer ingreso con una contrasena asignada.
 */
export function FormularioMiContrasena({
  etiquetaActual = 'Contraseña actual',
  boton = 'Cambiar mi contraseña',
  onCambiar,
}: {
  etiquetaActual?: string;
  boton?: string;
  onCambiar: (datos: { actual: string; nueva: string }) => Promise<void>;
}) {
  const [error, setError] = useState<unknown>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof esquema>, unknown, z.output<typeof esquema>>({
    resolver: zodResolver(esquema),
    defaultValues: { actual: '', nueva: '', repetir: '' },
  });
  const enviar = handleSubmit(async ({ actual, nueva }) => {
    setError(null);
    try {
      await onCambiar({ actual, nueva });
      reset();
    } catch (e) {
      setError(e);
    }
  });
  return (
    <form onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4" noValidate>
      <Campo etiqueta={etiquetaActual} obligatorio error={errors.actual?.message}>
        {({ id, describedBy, invalido }) => (
          <EntradaClave
            id={id}
            autoComplete="current-password"
            aria-describedby={describedBy}
            invalido={invalido}
            {...register('actual')}
          />
        )}
      </Campo>
      <Campo
        etiqueta="Contraseña nueva"
        obligatorio
        ayuda={`Al menos ${MINIMO_CONTRASENA} caracteres. Una frase que recuerdes sirve.`}
        error={errors.nueva?.message}
      >
        {({ id, describedBy, invalido }) => (
          <EntradaClave
            id={id}
            autoComplete="new-password"
            aria-describedby={describedBy}
            invalido={invalido}
            {...register('nueva')}
          />
        )}
      </Campo>
      <Campo etiqueta="Repite la contraseña nueva" obligatorio error={errors.repetir?.message}>
        {({ id, describedBy, invalido }) => (
          <EntradaClave
            id={id}
            autoComplete="new-password"
            aria-describedby={describedBy}
            invalido={invalido}
            {...register('repetir')}
          />
        )}
      </Campo>
      <ErrorEnLinea error={error} />
      <Boton type="submit" variante="principal" icono={KeyRound} disabled={isSubmitting}>
        {isSubmitting ? 'Cambiando…' : boton}
      </Boton>
    </form>
  );
}
