import { zodResolver } from '@hookform/resolvers/zod';
import {
  configurarCorreoSchema,
  contactoAgregadorSchema,
  probarCorreoSchema,
  type ConfiguracionCorreo,
  type ConfigurarCorreo,
} from '@convoca/compartido';
import { CircleCheck, CircleDashed, Save, Send } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Boton } from '../../ui/Boton';
import { Campo, EntradaTexto, Selector } from '../../ui/Campos';
import { EntradaClave } from '../../ui/EntradaClave';
import { TONOS_CHIP, clasesChip } from '../../ui/clases';
import { cx } from '../../ui/cx';
import { ErrorEnLinea } from '../../ui/MensajeError';
import { fechaCorta } from '../../utils/formato';

/** Activo (probado) o sin probar: decide si el registro pide codigo o la aprobacion del admin. */
export function EstadoCorreo({ configuracion }: { configuracion: ConfiguracionCorreo }) {
  return configuracion.activo ? (
    <span className={clasesChip('aprobado')}>
      <CircleCheck aria-hidden className={cx('size-4', TONOS_CHIP.aprobado.icono)} />
      Activo
      {configuracion.probadoEn && (
        <span className="font-cifra"> · probado el {fechaCorta(configuracion.probadoEn)}</span>
      )}
    </span>
  ) : (
    <span className={clasesChip('observado')}>
      <CircleDashed aria-hidden className={cx('size-4', TONOS_CHIP.observado.icono)} />
      {configuracion.host ? 'Sin probar' : 'Sin configurar'}
    </span>
  );
}

/** Lo que pasa mientras no hay correo, y lo que cambia cuando la prueba pasa. */
export function QueCambiaConCorreo({ activo }: { activo: boolean }) {
  return (
    <p className="text-[14px] text-texto-2">
      {activo
        ? 'Quien crea su cuenta recibe un código en su correo institucional y «Olvidé mi contraseña» funciona. Si cambias un dato, vuelve a probarlo.'
        : 'Mientras no haya un correo probado, las cuentas que piden estudiantes y docentes esperan tu aprobación en «Cuentas», y las contraseñas las restableces tú.'}
    </p>
  );
}

type EntradaCorreo = z.input<typeof configurarCorreoSchema>;

/**
 * El servidor de correo. Con Gmail: smtp.gmail.com, 587 (STARTTLS) y una contraseña de
 * aplicación. La guardada nunca vuelve: el campo vacío la conserva.
 */
export function FormularioCorreo({
  configuracion,
  onGuardar,
}: {
  configuracion: ConfiguracionCorreo;
  onGuardar: (datos: ConfigurarCorreo) => Promise<void>;
}) {
  const [error, setError] = useState<unknown>(null);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<EntradaCorreo, unknown, ConfigurarCorreo>({
    resolver: zodResolver(configurarCorreoSchema),
    defaultValues: {
      host: configuracion.host ?? 'smtp.gmail.com',
      puerto: configuracion.puerto ?? 587,
      seguro: configuracion.seguro,
      usuario: configuracion.usuario ?? '',
      password: '',
      remitente: configuracion.remitente ?? '',
    },
  });
  const enviar = handleSubmit(async (datos) => {
    setError(null);
    try {
      await onGuardar(datos);
      setValue('password', '');
    } catch (e) {
      setError(e);
    }
  });
  return (
    <form onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
        <Campo etiqueta="Servidor" obligatorio error={errors.host?.message}>
          {({ id, describedBy, invalido }) => (
            <EntradaTexto
              id={id}
              autoComplete="off"
              spellCheck={false}
              aria-describedby={describedBy}
              invalido={invalido}
              className="font-cifra"
              {...register('host')}
            />
          )}
        </Campo>
        <Campo etiqueta="Puerto" obligatorio error={errors.puerto && 'Un puerto válido'}>
          {({ id, describedBy, invalido }) => (
            <EntradaTexto
              id={id}
              inputMode="numeric"
              aria-describedby={describedBy}
              invalido={invalido}
              className="font-cifra"
              {...register('puerto')}
            />
          )}
        </Campo>
      </div>
      <Campo etiqueta="Cifrado" ayuda="Gmail: STARTTLS con el puerto 587.">
        {({ id, describedBy }) => (
          <Selector
            id={id}
            aria-describedby={describedBy}
            {...register('seguro', { setValueAs: (v: unknown) => v === true || v === 'true' })}
          >
            <option value="false">STARTTLS (puerto 587)</option>
            <option value="true">TLS directo (puerto 465)</option>
          </Selector>
        )}
      </Campo>
      <Campo etiqueta="Cuenta" obligatorio error={errors.usuario?.message}>
        {({ id, describedBy, invalido }) => (
          <EntradaTexto
            id={id}
            type="email"
            autoComplete="off"
            aria-describedby={describedBy}
            invalido={invalido}
            {...register('usuario')}
          />
        )}
      </Campo>
      <Campo
        etiqueta="Contraseña de aplicación"
        obligatorio={!configuracion.tieneContrasena}
        ayuda={
          configuracion.tieneContrasena
            ? 'Hay una guardada (no se muestra). Escribe otra solo para cambiarla.'
            : 'La crea la cuenta de Google en Seguridad › Verificación en dos pasos › Contraseñas de aplicaciones. No es la contraseña normal.'
        }
        error={errors.password?.message}
      >
        {({ id, describedBy, invalido }) => (
          <EntradaClave
            id={id}
            autoComplete="new-password"
            aria-describedby={describedBy}
            invalido={invalido}
            {...register('password')}
          />
        )}
      </Campo>
      <Campo
        etiqueta="Remitente"
        obligatorio
        ayuda="Como lo ve quien recibe el correo: «Convoca EFPISC <cuenta@gmail.com>»."
        error={errors.remitente?.message}
      >
        {({ id, describedBy, invalido }) => (
          <EntradaTexto
            id={id}
            autoComplete="off"
            aria-describedby={describedBy}
            invalido={invalido}
            {...register('remitente')}
          />
        )}
      </Campo>
      <ErrorEnLinea error={error} />
      <Boton type="submit" variante="secundario" icono={Save} disabled={isSubmitting}>
        {isSubmitting ? 'Guardando…' : 'Guardar'}
      </Boton>
    </form>
  );
}

/** «Enviar correo de prueba»: si llega al servidor, el correo queda activo. */
export function PruebaCorreo({
  paraInicial,
  desactivado = false,
  onProbar,
}: {
  paraInicial: string;
  desactivado?: boolean;
  onProbar: (para: string) => Promise<void>;
}) {
  const [error, setError] = useState<unknown>(null);
  const [enviado, setEnviado] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof probarCorreoSchema>, unknown, z.output<typeof probarCorreoSchema>>({
    resolver: zodResolver(probarCorreoSchema),
    defaultValues: { para: paraInicial },
  });
  const enviar = handleSubmit(async ({ para }) => {
    setError(null);
    setEnviado(null);
    try {
      await onProbar(para);
      setEnviado(para);
    } catch (e) {
      setError(e);
    }
  });
  return (
    <form onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4" noValidate>
      <Campo
        etiqueta="Enviar la prueba a"
        obligatorio
        ayuda="Un correo que puedas revisar ahora."
        error={errors.para?.message}
      >
        {({ id, describedBy, invalido }) => (
          <EntradaTexto
            id={id}
            type="email"
            aria-describedby={describedBy}
            invalido={invalido}
            {...register('para')}
          />
        )}
      </Campo>
      {enviado && (
        <p
          role="status"
          className="rounded-control border border-aprobado/40 bg-aprobado/10 p-3 text-[14px]"
        >
          El servidor aceptó el correo de prueba para{' '}
          <span className="font-cifra break-all">{enviado}</span>: revisa que haya llegado (mira
          también en spam).
        </p>
      )}
      <ErrorEnLinea error={error} />
      <Boton type="submit" variante="principal" icono={Send} disabled={desactivado || isSubmitting}>
        {isSubmitting ? 'Enviando…' : 'Enviar correo de prueba'}
      </Boton>
    </form>
  );
}

/** El correo que va en el User-Agent del agregador (vacío: ninguno). */
export function FormularioContacto({
  contacto,
  onGuardar,
}: {
  contacto: string | null;
  onGuardar: (contacto: string) => Promise<void>;
}) {
  const [error, setError] = useState<unknown>(null);
  const [guardado, setGuardado] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<
    z.input<typeof contactoAgregadorSchema>,
    unknown,
    z.output<typeof contactoAgregadorSchema>
  >({
    resolver: zodResolver(contactoAgregadorSchema),
    defaultValues: { contacto: contacto ?? '' },
  });
  const enviar = handleSubmit(async (datos) => {
    setError(null);
    setGuardado(false);
    try {
      await onGuardar(datos.contacto ?? '');
      setGuardado(true);
    } catch (e) {
      setError(e);
    }
  });
  return (
    <form onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4" noValidate>
      <Campo
        etiqueta="Correo de contacto del agregador"
        ayuda="Va en cada petición a los sitios de donde traemos eventos, para que puedan avisarnos si algo les molesta. Vacío: ninguno."
        error={errors.contacto?.message}
      >
        {({ id, describedBy, invalido }) => (
          <EntradaTexto
            id={id}
            type="email"
            aria-describedby={describedBy}
            invalido={invalido}
            {...register('contacto')}
          />
        )}
      </Campo>
      {guardado && (
        <p role="status" className="text-[14px] text-texto-2">
          Guardado: lo usa desde la próxima vez que corre el agregador.
        </p>
      )}
      <ErrorEnLinea error={error} />
      <Boton type="submit" variante="secundario" icono={Save} disabled={isSubmitting}>
        {isSubmitting ? 'Guardando…' : 'Guardar el contacto'}
      </Boton>
    </form>
  );
}
