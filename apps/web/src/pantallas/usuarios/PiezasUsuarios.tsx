import { zodResolver } from '@hookform/resolvers/zod';
import {
  CODIGO_CORREO,
  ROLES_DE_PERSONAL,
  ROL_DE_PERSONA,
  crearPersonalSchema,
  type CrearPersonal,
  type EditarUsuario,
  type UsuarioAdmin,
} from '@convoca/compartido';
import { GraduationCap, Power, PowerOff, Send, UserX } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Boton } from '../../ui/Boton';
import { Campo, EntradaTexto, Selector } from '../../ui/Campos';
import { ChipRol } from '../../ui/ChipsCuenta';
import { TONOS_CHIP, clasesChip } from '../../ui/clases';
import { cx } from '../../ui/cx';
import { ErrorEnLinea } from '../../ui/MensajeError';

/**
 * Una cuenta: sus roles vigentes (con su boton para quitarlos), agregar un rol de personal y
 * activar o desactivar. El rol ESTUDIANTE viene del padron: aqui no se toca. Nadie se quita a
 * si mismo el rol de administrador ni desactiva su propia cuenta.
 */
export function FilaUsuario({
  usuario,
  esYo = false,
  ocupado = false,
  onCambio,
}: {
  usuario: UsuarioAdmin;
  esYo?: boolean;
  ocupado?: boolean;
  onCambio: (cambio: EditarUsuario) => void;
}) {
  const nombre = `${usuario.nombres} ${usuario.apellidos}`;
  const faltan = ROLES_DE_PERSONAL.filter((r) => !usuario.roles.includes(r));
  return (
    <li
      className={cx(
        'flex flex-col gap-3 rounded-tarjeta border border-borde bg-superficie p-3 sm:p-4',
        !usuario.activo && 'border-dashed',
      )}
    >
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-56 flex-col">
          <p className={cx('font-medium', !usuario.activo && 'text-texto-2')}>
            {nombre}
            {esYo && <span className="font-normal text-texto-2"> (tú)</span>}
          </p>
          <p className="truncate font-cifra text-[13px] text-texto-2">{usuario.email}</p>
        </div>
        {!usuario.activo && (
          <span className={clasesChip('rechazado')}>
            <UserX aria-hidden className={cx('size-4', TONOS_CHIP.rechazado.icono)} />
            Desactivada
          </span>
        )}
        {usuario.enPadron && (
          <span className={clasesChip('apoyo')}>
            <GraduationCap aria-hidden className={cx('size-4', TONOS_CHIP.apoyo.icono)} />
            Del padrón
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {usuario.roles.length === 0 && (
          <span className="text-[14px] text-texto-2">Sin roles vigentes</span>
        )}
        {usuario.roles.map((rol) =>
          rol === 'ESTUDIANTE' || (esYo && rol === 'ADMIN') ? (
            <ChipRol key={rol} rol={rol} />
          ) : (
            <ChipRol
              key={rol}
              rol={rol}
              desactivado={ocupado}
              onQuitar={() => {
                onCambio({ quitarRol: rol });
              }}
            />
          ),
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {faltan.length > 0 && usuario.activo && (
          <Selector
            aria-label={`Agregar un rol a ${nombre}`}
            value=""
            disabled={ocupado}
            className="w-auto min-w-44"
            onChange={(e) => {
              const rol = faltan.find((r) => r === e.target.value);
              if (rol) onCambio({ agregarRol: rol });
            }}
          >
            <option value="">Agregar un rol…</option>
            {faltan.map((r) => (
              <option key={r} value={r}>
                {ROL_DE_PERSONA[r]}
              </option>
            ))}
          </Selector>
        )}
        {!esYo && (
          <Boton
            variante={usuario.activo ? 'fantasma' : 'secundario'}
            icono={usuario.activo ? PowerOff : Power}
            disabled={ocupado}
            onClick={() => {
              onCambio({ activo: !usuario.activo });
            }}
          >
            {usuario.activo ? 'Desactivar' : 'Activar'}
          </Boton>
        )}
      </div>
    </li>
  );
}

/**
 * Crear una cuenta de personal con su primer rol. La contrasena no la pone el admin.
 */
export function FormularioPersonal({
  onCrear,
  onCancelar,
}: {
  onCrear: (datos: CrearPersonal) => Promise<void>;
  onCancelar: () => void;
}) {
  const [error, setError] = useState<unknown>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof crearPersonalSchema>, unknown, CrearPersonal>({
    resolver: zodResolver(crearPersonalSchema),
    defaultValues: { email: '', nombres: '', apellidos: '', rol: 'DOCENTE' },
  });
  const enviar = handleSubmit(async (datos) => {
    setError(null);
    try {
      await onCrear(datos);
    } catch (e) {
      setError(e);
    }
  });
  return (
    <form onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4" noValidate>
      <Campo etiqueta="Correo" obligatorio error={errors.email?.message}>
        {({ id, describedBy, invalido }) => (
          <EntradaTexto
            id={id}
            type="email"
            inputMode="email"
            autoComplete="off"
            aria-describedby={describedBy}
            invalido={invalido}
            {...register('email')}
          />
        )}
      </Campo>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Nombres" obligatorio error={errors.nombres && 'Escribe sus nombres'}>
          {({ id, describedBy, invalido }) => (
            <EntradaTexto
              id={id}
              aria-describedby={describedBy}
              invalido={invalido}
              {...register('nombres')}
            />
          )}
        </Campo>
        <Campo etiqueta="Apellidos" obligatorio error={errors.apellidos && 'Escribe sus apellidos'}>
          {({ id, describedBy, invalido }) => (
            <EntradaTexto
              id={id}
              aria-describedby={describedBy}
              invalido={invalido}
              {...register('apellidos')}
            />
          )}
        </Campo>
      </div>
      <Campo etiqueta="Rol" obligatorio ayuda="Después puedes agregarle otros.">
        {({ id, describedBy }) => (
          <Selector id={id} aria-describedby={describedBy} {...register('rol')}>
            {ROLES_DE_PERSONAL.map((r) => (
              <option key={r} value={r}>
                {ROL_DE_PERSONA[r]}
              </option>
            ))}
          </Selector>
        )}
      </Campo>
      <p className="text-[13px] text-texto-2">
        No le pones contraseña: al crear la cuenta le enviamos un correo de bienvenida con un código
        para que elija la suya. Vale {CODIGO_CORREO.horasBienvenida} horas; si vence, pide otro con
        «Olvidé mi contraseña».
      </p>
      <ErrorEnLinea error={error} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Boton variante="fantasma" onClick={onCancelar}>
          Cancelar
        </Boton>
        <Boton type="submit" variante="principal" icono={Send} disabled={isSubmitting}>
          {isSubmitting ? 'Creando…' : 'Crear y enviar el correo'}
        </Boton>
      </div>
    </form>
  );
}
