import { zodResolver } from '@hookform/resolvers/zod';
import {
  CODIGO_CORREO,
  SUGERENCIAS_INTERESES,
  SUGERENCIAS_TECNOLOGIAS,
  contrasenaSchema,
  type CodigoEnviado,
  type DatosDelPadron,
  type TipoPadron,
} from '@convoca/compartido';
import { ArrowRight, BadgeCheck, KeyRound, Mail, RotateCw, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Boton } from '../../ui/Boton';
import { cx } from '../../ui/cx';
import { Campo, EntradaTexto, Selector } from '../../ui/Campos';
import { EntradaClave } from '../../ui/EntradaClave';
import { EntradaCodigo } from '../../ui/EntradaCodigo';
import { EntradaEtiquetas } from '../../ui/EntradaEtiquetas';
import { ErrorEnLinea } from '../../ui/MensajeError';

/**
 * Los pasos de crear una cuenta y de recuperar la contrasena. No llaman a la API: reciben
 * que hacer (onEnviar, onVerificar...) y muestran el error que devuelva. Asi la galeria los
 * muestra con datos ficticios y las pantallas solo los encadenan.
 */

// ---------------------------------------------------------------------------
// 1. El correo
// ---------------------------------------------------------------------------

const correoSchema = z.object({
  correo: z.string().trim().toLowerCase().min(3, 'Escribe tu correo').max(150),
});

export function PasoCorreo({
  ayuda,
  boton,
  onEnviar,
  onTengoCodigo,
  correoInicial = '',
}: {
  ayuda: string;
  boton: string;
  /** El que trae el enlace del correo (?correo=). */
  correoInicial?: string;
  onEnviar: (correo: string) => Promise<void>;
  /** «Ya tengo un código»: sigue sin pedir otro (el que llego antes dejaria de valer). */
  onTengoCodigo?: (correo: string) => void;
}) {
  const [error, setError] = useState<unknown>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof correoSchema>, unknown, z.output<typeof correoSchema>>({
    resolver: zodResolver(correoSchema),
    defaultValues: { correo: correoInicial },
  });
  const enviar = handleSubmit(async ({ correo }) => {
    setError(null);
    try {
      await onEnviar(correo);
    } catch (e) {
      setError(e);
    }
  });
  return (
    <form onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4" noValidate>
      <Campo
        etiqueta="Correo institucional"
        obligatorio
        ayuda={ayuda}
        error={errors.correo?.message}
      >
        {({ id, describedBy, invalido }) => (
          <EntradaTexto
            id={id}
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="nombre@undac.edu.pe"
            aria-describedby={describedBy}
            invalido={invalido}
            {...register('correo')}
          />
        )}
      </Campo>
      <ErrorEnLinea error={error} />
      <Boton type="submit" variante="principal" icono={Mail} ancho disabled={isSubmitting}>
        {isSubmitting ? 'Enviando…' : boton}
      </Boton>
      {onTengoCodigo && (
        <Boton
          variante="secundario"
          icono={KeyRound}
          ancho
          disabled={isSubmitting}
          onClick={(e) => {
            void handleSubmit(({ correo }) => {
              onTengoCodigo(correo);
            })(e);
          }}
        >
          Ya tengo un código
        </Boton>
      )}
    </form>
  );
}

// ---------------------------------------------------------------------------
// 2. El codigo (con su reenvio)
// ---------------------------------------------------------------------------

/** Segundos que faltan para un instante (ISO); el reloj avanza cada segundo. */
function useSegundosHasta(instante: string): number {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const reloj = setInterval(() => {
      setAhora(Date.now());
    }, 1000);
    return () => {
      clearInterval(reloj);
    };
  }, []);
  return Math.max(0, Math.ceil((Date.parse(instante) - ahora) / 1000));
}

const codigoSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'El código tiene 6 dígitos');

/**
 * "Te enviamos un codigo a ...", el reenvio con su espera y el enlace para cambiar de correo.
 * Sin `enviado`, el codigo llego por otro lado (un correo anterior): se puede pedir otro
 * al momento.
 */
function AvisoCodigo({
  correo,
  enviado,
  onReenviar,
  onCambiarCorreo,
}: {
  correo: string;
  enviado: CodigoEnviado | null;
  onReenviar: () => Promise<void>;
  onCambiarCorreo: () => void;
}) {
  const espera = useSegundosHasta(enviado?.reenviarDesde ?? '1970-01-01T00:00:00Z');
  const [error, setError] = useState<unknown>(null);
  const [reenviando, setReenviando] = useState(false);
  return (
    <div className="flex flex-col gap-2 rounded-control border border-borde bg-superficie p-3 text-[14px]">
      {enviado ? (
        <>
          <p>
            Te enviamos un código de {CODIGO_CORREO.digitos} dígitos a{' '}
            <span className="font-cifra break-all">{correo}</span>. Vence en{' '}
            {CODIGO_CORREO.minutosVigencia} minutos.
          </p>
          <p className="text-texto-2">Si no lo ves, revisa la carpeta de spam.</p>
        </>
      ) : (
        <>
          <p>
            Escribe el código de {CODIGO_CORREO.digitos} dígitos que te llegó a{' '}
            <span className="font-cifra break-all">{correo}</span>.
          </p>
          <p className="text-texto-2">
            Si ya venció o no lo encuentras, pide uno nuevo: el anterior deja de valer.
          </p>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <Boton
          variante="fantasma"
          icono={RotateCw}
          disabled={espera > 0 || reenviando}
          onClick={() => {
            setError(null);
            setReenviando(true);
            onReenviar()
              .catch((e: unknown) => {
                setError(e);
              })
              .finally(() => {
                setReenviando(false);
              });
          }}
        >
          {espera > 0 ? (
            <>
              Reenviar en <span className="font-cifra tabular-nums">{espera}</span> s
            </>
          ) : enviado ? (
            'Reenviar el código'
          ) : (
            'Enviarme uno nuevo'
          )}
        </Boton>
        <Boton variante="fantasma" onClick={onCambiarCorreo}>
          Usar otro correo
        </Boton>
      </div>
      <ErrorEnLinea error={error} />
    </div>
  );
}

export function PasoCodigo({
  correo,
  enviado,
  onVerificar,
  onReenviar,
  onCambiarCorreo,
}: {
  correo: string;
  /** null: se llego por el enlace del correo (el codigo ya se envio antes). */
  enviado: CodigoEnviado | null;
  onVerificar: (codigo: string) => Promise<void>;
  onReenviar: () => Promise<void>;
  onCambiarCorreo: () => void;
}) {
  const [error, setError] = useState<unknown>(null);
  const esquema = z.object({ codigo: codigoSchema });
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof esquema>, unknown, z.output<typeof esquema>>({
    resolver: zodResolver(esquema),
    defaultValues: { codigo: '' },
  });
  const enviar = handleSubmit(async ({ codigo }) => {
    setError(null);
    try {
      await onVerificar(codigo);
    } catch (e) {
      setError(e);
    }
  });
  return (
    <div className="flex flex-col gap-4">
      <AvisoCodigo
        correo={correo}
        enviado={enviado}
        onReenviar={onReenviar}
        onCambiarCorreo={onCambiarCorreo}
      />
      <form onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4" noValidate>
        <Campo etiqueta="Código" obligatorio error={errors.codigo?.message}>
          {({ id, describedBy, invalido }) => (
            <EntradaCodigo
              id={id}
              aria-describedby={describedBy}
              invalido={invalido}
              {...register('codigo')}
            />
          )}
        </Campo>
        <ErrorEnLinea error={error} />
        <Boton
          type="submit"
          variante="principal"
          iconoFinal={ArrowRight}
          ancho
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Comprobando…' : 'Continuar'}
        </Boton>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. La cuenta: contrasena y perfil (el nombre viene del padron)
// ---------------------------------------------------------------------------

const coinciden = {
  check: (d: { password: string; repetir: string }) => d.password === d.repetir,
  opciones: { path: ['repetir'], error: 'Las contraseñas no coinciden' },
};

/** El semestre solo se le pide a un estudiante: un docente no tiene ese campo. */
const cuentaSchema = (estudiante: boolean) =>
  z
    .object({
      password: contrasenaSchema,
      repetir: z.string(),
      ciclo: estudiante
        ? z.number({ error: 'Elige tu semestre' }).int().min(1).max(10)
        : z
            .unknown()
            .optional()
            .transform(() => null),
      telefono: z
        .string()
        .trim()
        .regex(/^(9\d{8})?$/, 'Un celular de 9 dígitos que empieza con 9'),
    })
    .refine(coinciden.check, coinciden.opciones);
type EsquemaCuenta = ReturnType<typeof cuentaSchema>;

export interface PerfilNuevo {
  password: string;
  /** null para un docente. */
  ciclo: number | null;
  telefono: string | null;
  intereses: string[];
  tecnologias: string[];
}

/**
 * Lo que se sabe de quien se registra: con codigo, lo que dice el padron (nombre incluido);
 * sin correo, solo su correo y si es estudiante o docente (nadie probo que el correo sea suyo).
 */
export type QuienSeRegistra = DatosDelPadron | { correo: string; tipo: TipoPadron };

export function PasoCuenta({
  datos,
  onCrear,
}: {
  datos: QuienSeRegistra;
  onCrear: (perfil: PerfilNuevo) => Promise<void>;
}) {
  const conNombre = 'nombres' in datos;
  const [error, setError] = useState<unknown>(null);
  const [intereses, setIntereses] = useState<string[]>([]);
  const [tecnologias, setTecnologias] = useState<string[]>([]);
  const estudiante = datos.tipo === 'ESTUDIANTE';
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.input<EsquemaCuenta>, unknown, z.output<EsquemaCuenta>>({
    resolver: zodResolver(cuentaSchema(estudiante)),
    defaultValues: { password: '', repetir: '', telefono: '' },
  });
  const enviar = handleSubmit(async ({ password, ciclo, telefono }) => {
    setError(null);
    try {
      await onCrear({
        password,
        ciclo: estudiante && typeof ciclo === 'number' ? ciclo : null,
        telefono: telefono || null,
        intereses,
        tecnologias: estudiante ? tecnologias : [],
      });
    } catch (e) {
      setError(e);
    }
  });

  return (
    <form onSubmit={(e) => void enviar(e)} className="flex flex-col gap-5" noValidate>
      <div className="flex flex-col gap-1 rounded-control border border-borde bg-superficie p-3">
        <p className="flex items-center gap-1.5 font-cifra text-[11px] tracking-[0.08em] text-texto-2 uppercase">
          <BadgeCheck aria-hidden className="size-4 text-aprobado" />
          Del padrón de la escuela
        </p>
        {conNombre ? (
          <>
            <p className="text-[18px] font-medium">
              {datos.nombres} {datos.apellidos}
            </p>
            <p className="text-[14px] text-texto-2">
              <span className="font-cifra break-all">{datos.correo}</span>
              {datos.anioIngreso === null ? (
                ' · docente'
              ) : (
                <>
                  {' '}
                  · ingreso <span className="font-cifra">{datos.anioIngreso}</span>
                </>
              )}
            </p>
            <p className="text-[13px] text-texto-2">
              Si tu nombre está mal escrito, pide a dirección que lo corrija en el padrón.
            </p>
          </>
        ) : (
          <>
            <p className="text-[14px]">
              <span className="font-cifra break-all">{datos.correo}</span>
              {estudiante ? ' · estudiante' : ' · docente'}
            </p>
            <p className="text-[13px] text-texto-2">
              Por ahora no enviamos códigos por correo: la administración revisa tu pedido y, cuando
              lo apruebe, entras con esta contraseña.
            </p>
          </>
        )}
      </div>

      <Campo
        etiqueta="Contraseña"
        obligatorio
        ayuda="Al menos 10 caracteres. Una frase que recuerdes sirve."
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
      <Campo etiqueta="Repite la contraseña" obligatorio error={errors.repetir?.message}>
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
      <div className={cx('grid gap-4', estudiante && 'sm:grid-cols-2')}>
        {estudiante && (
          <Campo etiqueta="Semestre que cursas" obligatorio error={errors.ciclo?.message}>
            {({ id, describedBy, invalido }) => (
              <Selector
                id={id}
                aria-describedby={describedBy}
                invalido={invalido}
                defaultValue=""
                {...register('ciclo', { valueAsNumber: true })}
              >
                <option value="" disabled>
                  Elige…
                </option>
                {Array.from({ length: 10 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    {i + 1}.º semestre
                  </option>
                ))}
              </Selector>
            )}
          </Campo>
        )}
        <Campo etiqueta="Celular" error={errors.telefono?.message}>
          {({ id, describedBy, invalido }) => (
            <EntradaTexto
              id={id}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="987654321"
              aria-describedby={describedBy}
              invalido={invalido}
              {...register('telefono')}
            />
          )}
        </Campo>
      </div>
      <EntradaEtiquetas
        etiqueta="Intereses"
        valor={intereses}
        onCambiar={setIntereses}
        sugerencias={SUGERENCIAS_INTERESES}
      />
      {estudiante && (
        <EntradaEtiquetas
          etiqueta="Tecnologías"
          valor={tecnologias}
          onCambiar={setTecnologias}
          sugerencias={SUGERENCIAS_TECNOLOGIAS}
        />
      )}
      <ErrorEnLinea error={error} />
      <Boton type="submit" variante="principal" icono={UserPlus} ancho disabled={isSubmitting}>
        {conNombre
          ? isSubmitting
            ? 'Creando tu cuenta…'
            : 'Crear mi cuenta'
          : isSubmitting
            ? 'Pidiendo tu cuenta…'
            : 'Pedir mi cuenta'}
      </Boton>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Recuperar: codigo y contrasena nueva en un solo paso
// ---------------------------------------------------------------------------

const nuevaClaveSchema = z
  .object({ codigo: codigoSchema, password: contrasenaSchema, repetir: z.string() })
  .refine(coinciden.check, coinciden.opciones);

export function PasoNuevaClave({
  correo,
  enviado,
  onCambiar,
  onReenviar,
  onCambiarCorreo,
}: {
  correo: string;
  /** null: llego por un correo anterior, no se pidio aqui. */
  enviado: CodigoEnviado | null;
  onCambiar: (codigo: string, password: string) => Promise<void>;
  onReenviar: () => Promise<void>;
  onCambiarCorreo: () => void;
}) {
  const [error, setError] = useState<unknown>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof nuevaClaveSchema>, unknown, z.output<typeof nuevaClaveSchema>>({
    resolver: zodResolver(nuevaClaveSchema),
    defaultValues: { codigo: '', password: '', repetir: '' },
  });
  const enviar = handleSubmit(async ({ codigo, password }) => {
    setError(null);
    try {
      await onCambiar(codigo, password);
    } catch (e) {
      setError(e);
    }
  });
  return (
    <div className="flex flex-col gap-4">
      <AvisoCodigo
        correo={correo}
        enviado={enviado}
        onReenviar={onReenviar}
        onCambiarCorreo={onCambiarCorreo}
      />
      <form onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4" noValidate>
        <Campo etiqueta="Código" obligatorio error={errors.codigo?.message}>
          {({ id, describedBy, invalido }) => (
            <EntradaCodigo
              id={id}
              aria-describedby={describedBy}
              invalido={invalido}
              {...register('codigo')}
            />
          )}
        </Campo>
        <Campo
          etiqueta="Contraseña nueva"
          obligatorio
          ayuda="Al menos 10 caracteres."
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
        <Campo etiqueta="Repite la contraseña" obligatorio error={errors.repetir?.message}>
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
        <Boton type="submit" variante="principal" icono={KeyRound} ancho disabled={isSubmitting}>
          {isSubmitting ? 'Guardando…' : 'Guardar la contraseña'}
        </Boton>
      </form>
    </div>
  );
}
