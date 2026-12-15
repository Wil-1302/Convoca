import { zodResolver } from '@hookform/resolvers/zod';
import {
  ROLES_DE_PERSONAL,
  ROL_DE_PERSONA,
  crearPersonalSchema,
  restablecerContrasenaSchema,
  type CrearPersonal,
  type CuentaPendiente,
  type EditarUsuario,
  type RestablecerContrasena,
  type UsuarioAdmin,
} from '@convoca/compartido';
import {
  Check,
  Copy,
  Dices,
  GraduationCap,
  KeyRound,
  Power,
  PowerOff,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Boton } from '../../ui/Boton';
import { Campo, EntradaTexto, Selector } from '../../ui/Campos';
import { ChipRol } from '../../ui/ChipsCuenta';
import { TONOS_CHIP, clasesChip } from '../../ui/clases';
import { cx } from '../../ui/cx';
import { ErrorEnLinea } from '../../ui/MensajeError';
import { generarContrasena } from '../../utils/contrasena';
import { fechaCorta } from '../../utils/formato';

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
  onRestablecer,
}: {
  usuario: UsuarioAdmin;
  esYo?: boolean;
  ocupado?: boolean;
  onCambio: (cambio: EditarUsuario) => void;
  /** Contrasena temporal (no la propia: esa se cambia en «Mi cuenta»). */
  onRestablecer?: () => void;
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
        {!esYo && usuario.activo && onRestablecer && (
          <Boton variante="fantasma" icono={KeyRound} disabled={ocupado} onClick={onRestablecer}>
            Restablecer contraseña
          </Boton>
        )}
      </div>
    </li>
  );
}

/**
 * Crear una cuenta de personal: sus roles y la contrasena que le das (la escribes o la
 * generas). No sale ningun correo; al entrar por primera vez tendra que cambiarla.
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
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof crearPersonalSchema>, unknown, CrearPersonal>({
    resolver: zodResolver(crearPersonalSchema),
    defaultValues: { email: '', nombres: '', apellidos: '', roles: [], password: '' },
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
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-[14px] font-medium">
          Roles <span className="text-texto-2">(uno o varios)</span>
        </legend>
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
          {ROLES_DE_PERSONAL.map((r) => (
            <label
              key={r}
              className="flex min-h-11 items-center gap-2 rounded-control px-2 text-[14px] hover:bg-texto/6"
            >
              <input
                type="checkbox"
                value={r}
                className="size-5 accent-acento"
                {...register('roles')}
              />
              {ROL_DE_PERSONA[r]}
            </label>
          ))}
        </div>
        {errors.roles && (
          <p className="text-[13px] text-rechazado">
            {errors.roles.message ?? 'Elige al menos un rol'}
          </p>
        )}
      </fieldset>
      <Campo
        etiqueta="Contraseña"
        obligatorio
        ayuda="Escríbela o genérala. Se la das en persona: al entrar por primera vez tendrá que cambiarla."
        error={errors.password?.message}
      >
        {({ id, describedBy, invalido }) => (
          <div className="flex gap-2">
            <EntradaTexto
              id={id}
              autoComplete="off"
              spellCheck={false}
              aria-describedby={describedBy}
              invalido={invalido}
              className="font-cifra"
              {...register('password')}
            />
            <Boton
              variante="secundario"
              icono={Dices}
              onClick={() => {
                setValue('password', generarContrasena(), { shouldValidate: true });
              }}
            >
              Generar
            </Boton>
          </div>
        )}
      </Campo>
      <p className="text-[13px] text-texto-2">No le enviamos ningún correo.</p>
      <ErrorEnLinea error={error} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Boton variante="fantasma" onClick={onCancelar}>
          Cancelar
        </Boton>
        <Boton type="submit" variante="principal" icono={UserPlus} disabled={isSubmitting}>
          {isSubmitting ? 'Creando…' : 'Crear la cuenta'}
        </Boton>
      </div>
    </form>
  );
}

/**
 * La contrasena de una cuenta recien creada, una sola vez: el admin la copia o la anota para
 * darla en persona. Al cerrar este aviso no se vuelve a ver (la API nunca la devuelve).
 */
export function ContrasenaAsignada({
  email,
  password,
  onListo,
  restablecida = false,
}: {
  email: string;
  password: string;
  onListo: () => void;
  /** Una cuenta que ya existia: su contrasena temporal. */
  restablecida?: boolean;
}) {
  const [copiada, setCopiada] = useState(false);
  return (
    <div
      role="status"
      className="mb-4 flex flex-col gap-3 rounded-tarjeta border border-aprobado/40 bg-aprobado/10 p-4"
    >
      <p className="text-[15px]">
        {restablecida ? 'Contraseña restablecida para ' : 'Cuenta creada para '}
        <span className="font-cifra break-all">{email}</span>.{' '}
        {restablecida ? 'Su contraseña temporal:' : 'Su contraseña:'}
      </p>
      <p className="rounded-control border border-borde-fuerte bg-elevada px-3 py-2 font-cifra text-[18px] tracking-[0.04em] break-all">
        {password}
      </p>
      <p className="text-[13px] text-texto-2">
        Cópiala o anótala ahora: no se vuelve a mostrar. Al entrar por primera vez tendrá que
        cambiarla.
      </p>
      <div className="flex flex-wrap gap-2">
        <Boton
          variante="secundario"
          icono={copiada ? Check : Copy}
          onClick={() => {
            void navigator.clipboard.writeText(password).then(() => {
              setCopiada(true);
            });
          }}
        >
          {copiada ? 'Copiada' : 'Copiar'}
        </Boton>
        <Boton variante="fantasma" onClick={onListo}>
          Listo, ya la tengo
        </Boton>
      </div>
    </div>
  );
}

/**
 * La contrasena temporal de una cuenta: la escribe el admin o la genera. Se muestra una vez
 * (ContrasenaAsignada) y la persona la cambia al entrar; sus sesiones abiertas se cierran.
 */
export function FormularioRestablecer({
  email,
  onRestablecer,
  onCancelar,
}: {
  email: string;
  onRestablecer: (password: string) => Promise<void>;
  onCancelar: () => void;
}) {
  const [error, setError] = useState<unknown>(null);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RestablecerContrasena>({
    resolver: zodResolver(restablecerContrasenaSchema),
    defaultValues: { password: '' },
  });
  const enviar = handleSubmit(async ({ password }) => {
    setError(null);
    try {
      await onRestablecer(password);
    } catch (e) {
      setError(e);
    }
  });
  return (
    <form onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4" noValidate>
      <p className="text-[14px] text-texto-2">
        Para <span className="font-cifra break-all text-texto">{email}</span>. Se cierran sus
        sesiones abiertas y, al entrar con esta contraseña, tendrá que elegir la suya.
      </p>
      <Campo etiqueta="Contraseña temporal" obligatorio error={errors.password?.message}>
        {({ id, describedBy, invalido }) => (
          <div className="flex gap-2">
            <EntradaTexto
              id={id}
              autoComplete="off"
              spellCheck={false}
              aria-describedby={describedBy}
              invalido={invalido}
              className="font-cifra"
              {...register('password')}
            />
            <Boton
              variante="secundario"
              icono={Dices}
              onClick={() => {
                setValue('password', generarContrasena(), { shouldValidate: true });
              }}
            >
              Generar
            </Boton>
          </div>
        )}
      </Campo>
      <ErrorEnLinea error={error} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Boton variante="fantasma" onClick={onCancelar}>
          Cancelar
        </Boton>
        <Boton type="submit" variante="principal" icono={KeyRound} disabled={isSubmitting}>
          {isSubmitting ? 'Restableciendo…' : 'Restablecer'}
        </Boton>
      </div>
    </form>
  );
}

/**
 * Una cuenta que pidio alguien del padron sin correo configurado: quien es (estudiante con su
 * año y semestre, o docente), cuando la pidio, y aprobarla o rechazarla. Rechazar se confirma
 * y deja el correo libre para volver a registrarse.
 */
export function FilaPendiente({
  cuenta,
  ocupado = false,
  onDecidir,
}: {
  cuenta: CuentaPendiente;
  ocupado?: boolean;
  onDecidir: (aprobar: boolean) => void;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const nombre = `${cuenta.nombres} ${cuenta.apellidos}`;
  return (
    <li className="flex flex-col gap-3 rounded-tarjeta border border-dashed border-observado/60 bg-superficie p-3 sm:p-4">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
        <div className="flex min-w-0 flex-1 basis-56 flex-col">
          <p className="font-medium">{nombre}</p>
          <p className="truncate font-cifra text-[13px] text-texto-2">{cuenta.email}</p>
        </div>
        <p className="text-[13px] text-texto-2">
          {cuenta.tipo === 'DOCENTE' ? 'Docente' : 'Estudiante'}
          {cuenta.anioIngreso !== null && (
            <>
              {' '}
              · ingreso <span className="font-cifra">{cuenta.anioIngreso}</span>
            </>
          )}
          {cuenta.ciclo !== null && <> · {cuenta.ciclo}.º semestre</>}
          {' · pedida el '}
          <span className="font-cifra">{fechaCorta(cuenta.pedidaEn)}</span>
        </p>
      </div>
      {confirmando ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[14px]">¿Rechazar la cuenta de {nombre}? Podrá pedirla de nuevo.</p>
          <Boton
            variante="secundario"
            icono={UserX}
            disabled={ocupado}
            onClick={() => {
              onDecidir(false);
            }}
          >
            Sí, rechazar
          </Boton>
          <Boton
            variante="fantasma"
            onClick={() => {
              setConfirmando(false);
            }}
          >
            No
          </Boton>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Boton
            variante="principal"
            icono={UserCheck}
            disabled={ocupado}
            aria-label={`Aprobar la cuenta de ${nombre}`}
            onClick={() => {
              onDecidir(true);
            }}
          >
            Aprobar
          </Boton>
          <Boton
            variante="fantasma"
            icono={UserX}
            disabled={ocupado}
            aria-label={`Rechazar la cuenta de ${nombre}`}
            onClick={() => {
              setConfirmando(true);
            }}
          >
            Rechazar
          </Boton>
        </div>
      )}
    </li>
  );
}
