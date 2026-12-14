import {
  type CampoSugerible,
  type ModalidadEvento,
  type SugerenciaEvento,
  type TipoEvento,
} from '@convoca/compartido';
import { ArrowLeft, ScanSearch, Send } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useCrearEvento } from '../api/consultas';
import { eventos as apiEventos } from '../api/endpoints';
import { EntradaPortada } from '../ui/EntradaPortada';
import { useSesion } from '../session/useSesion';
import { Boton } from '../ui/Boton';
import { AreaTexto, Campo, Casilla, EntradaFecha, EntradaTexto, Selector } from '../ui/Campos';
import { MODALIDADES, TIPOS_EVENTO } from '../ui/catalogos';
import { Encabezado } from '../ui/Encabezado';
import { ErrorEnLinea } from '../ui/MensajeError';
import { erroresPorCampo } from '../utils/errores';
import { leerSugerencia } from '../utils/eventos';
import { portadaGeneradaPng } from '../utils/portada';

interface Formulario {
  titulo: string;
  tipo: TipoEvento | '';
  modalidad: ModalidadEvento | '';
  organizador: string;
  descripcion: string;
  fechaInicio: string; // "AAAA-MM-DDTHH:MM" de Lima (datetime-local)
  fechaFin: string;
  inscripcionCierra: string;
  sede: string;
  ciudad: string;
  urlOficial: string;
  costo: string;
  requisitos: string;
  premio: string;
  otorgaCertificado: boolean;
  requiereViaje: boolean;
}

/** datetime-local no tiene zona: lo que se escribe es hora de Lima (UTC-5 todo el anio). */
const aIsoLima = (valor: string): string => `${valor}:00-05:00`;
const vacioANull = (valor: string): string | null => valor.trim() || null;

const VACIO: Formulario = {
  titulo: '',
  tipo: '',
  modalidad: '',
  organizador: '',
  descripcion: '',
  fechaInicio: '',
  fechaFin: '',
  inscripcionCierra: '',
  sede: '',
  ciudad: '',
  urlOficial: '',
  costo: '',
  requisitos: '',
  premio: '',
  otorgaCertificado: false,
  requiereViaje: false,
};

function valoresIniciales(sugerencia: SugerenciaEvento | null): Formulario {
  const v = sugerencia?.valores ?? {};
  return {
    ...VACIO,
    ...Object.fromEntries(
      Object.entries(v).map(([campo, valor]) => [
        campo,
        typeof valor === 'number' ? String(valor) : valor,
      ]),
    ),
  };
}

/** Un bloque del formulario, con su rotulo tecnico. */
function Bloque({
  numero,
  titulo,
  children,
}: {
  numero: string;
  titulo: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="flex flex-col gap-4 rounded-tarjeta border border-borde bg-superficie p-4 sm:p-6">
      <legend className="sr-only">{titulo}</legend>
      <div aria-hidden className="flex items-baseline gap-3">
        <span className="font-cifra text-[11px] tracking-[0.08em] text-acento">{numero}</span>
        <span className="text-[18px] font-semibold">{titulo}</span>
      </div>
      {children}
    </fieldset>
  );
}

/**
 * Publicar un evento. El de un estudiante queda PENDIENTE hasta que dirección lo verifica;
 * el de un docente, promotor o director nace verificado (lo decide la API).
 *
 * Preparado para llenarse desde afuera: `state.sugerencia` (ver `sugerenciaEventoSchema`)
 * pone los valores y marca con «Revisar» los campos dudosos hasta que la persona los toca.
 */
export function EventoNuevo() {
  const navegar = useNavigate();
  const estado: unknown = useLocation().state;
  const crear = useCrearEvento();
  const { tieneRol } = useSesion();
  const nacePublicado = tieneRol('PROMOTOR', 'DOCENTE', 'DIRECTOR');
  const [sugerencia] = useState(() => leerSugerencia(estado));
  const [portada, setPortada] = useState<Blob | null>(null);
  const [errorPortada, setErrorPortada] = useState<string | undefined>();
  const [subiendo, setSubiendo] = useState(false);
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors, dirtyFields },
  } = useForm<Formulario>({ defaultValues: valoresIniciales(sugerencia) });
  const modalidad = useWatch({ control, name: 'modalidad' });
  const porRevisar = new Set<CampoSugerible>(sugerencia?.revisar ?? []);
  /** «Revisar» se va apenas la persona cambia el campo. */
  const revisar = (campo: CampoSugerible & keyof Formulario) =>
    porRevisar.has(campo) && !dirtyFields[campo];

  const enviar = handleSubmit(async (f) => {
    if (f.tipo === '' || f.modalidad === '') return;
    setErrorPortada(undefined);
    let portadaClave: string | undefined;
    // Sin imagen, la portada generada se dibuja aqui y se sube como cualquier otra.
    const generada = portada
      ? null
      : await portadaGeneradaPng({ titulo: f.titulo.trim(), tipo: f.tipo, modalidad: f.modalidad });
    const archivo = portada ?? generada;
    if (archivo) {
      setSubiendo(true);
      try {
        portadaClave = (await apiEventos.subirPortada(archivo)).clave;
      } catch (error) {
        setErrorPortada(
          error instanceof Error
            ? error.message
            : 'No pudimos subir la portada. Inténtalo de nuevo.',
        );
        return;
      } finally {
        setSubiendo(false);
      }
    }
    try {
      const evento = await crear.mutateAsync({
        titulo: f.titulo.trim(),
        tipo: f.tipo,
        modalidad: f.modalidad,
        organizador: f.organizador.trim(),
        descripcion: f.descripcion.trim(),
        fechaInicio: aIsoLima(f.fechaInicio),
        fechaFin: aIsoLima(f.fechaFin),
        inscripcionCierra: f.inscripcionCierra ? aIsoLima(f.inscripcionCierra) : null,
        sede: f.modalidad === 'VIRTUAL' ? null : vacioANull(f.sede),
        ciudad: f.modalidad === 'VIRTUAL' ? null : vacioANull(f.ciudad),
        urlOficial: vacioANull(f.urlOficial),
        costo: f.costo.trim() ? Number(f.costo) : null,
        requisitos: vacioANull(f.requisitos),
        premio: vacioANull(f.premio),
        ...(portadaClave ? { portadaClave } : {}),
        otorgaCertificado: f.otorgaCertificado,
        requiereViaje: f.requiereViaje,
        etiquetas: [],
      });
      void navegar(`/eventos/${evento.id}`, { replace: true });
    } catch (error) {
      for (const [campo, mensaje] of Object.entries(erroresPorCampo(error))) {
        setError(campo as keyof Formulario, { message: mensaje });
      }
    }
  });

  const requerido = (mensaje: string) => ({ required: mensaje });
  const enviando = subiendo || crear.isPending;

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        to="/cartelera"
        className="mb-2 inline-flex min-h-11 items-center gap-2 text-[14px] text-texto-2 hover:text-texto"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Volver a la cartelera
      </Link>
      <Encabezado
        titulo="Publicar un evento"
        bajada={
          nacePublicado
            ? 'Aparecerá en la cartelera apenas lo publiques.'
            : 'Dirección lo revisará antes de que aparezca en la cartelera.'
        }
      />

      {sugerencia && porRevisar.size > 0 && (
        <p className="mb-4 flex items-start gap-2 rounded-control border border-observado/35 bg-observado/8 p-3 text-[14px]">
          <ScanSearch aria-hidden className="mt-0.5 size-4 shrink-0 text-observado" />
          <span>
            Completamos algunos campos
            {sugerencia.origen ? ` a partir de ${sugerencia.origen}` : ''}. Revisa los marcados
            antes de publicar.
          </span>
        </p>
      )}

      <form onSubmit={(e) => void enviar(e)} noValidate className="flex flex-col gap-4">
        <Bloque numero="01" titulo="Qué es">
          <Campo
            etiqueta="Nombre del evento"
            obligatorio
            revisar={revisar('titulo')}
            error={errors.titulo?.message}
          >
            {({ id, describedBy, invalido }) => (
              <EntradaTexto
                id={id}
                aria-describedby={describedBy}
                invalido={invalido}
                {...register('titulo', requerido('Escribe el nombre del evento'))}
              />
            )}
          </Campo>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo
              etiqueta="Tipo"
              obligatorio
              revisar={revisar('tipo')}
              error={errors.tipo?.message}
            >
              {({ id, describedBy, invalido }) => (
                <Selector
                  id={id}
                  aria-describedby={describedBy}
                  invalido={invalido}
                  {...register('tipo', requerido('Elige el tipo de evento'))}
                >
                  <option value="">Elige una opción</option>
                  {Object.entries(TIPOS_EVENTO).map(([valor, nombre]) => (
                    <option key={valor} value={valor}>
                      {nombre}
                    </option>
                  ))}
                </Selector>
              )}
            </Campo>
            <Campo
              etiqueta="Modalidad"
              obligatorio
              revisar={revisar('modalidad')}
              error={errors.modalidad?.message}
            >
              {({ id, describedBy, invalido }) => (
                <Selector
                  id={id}
                  aria-describedby={describedBy}
                  invalido={invalido}
                  {...register('modalidad', requerido('Elige la modalidad'))}
                >
                  <option value="">Elige una opción</option>
                  {Object.entries(MODALIDADES).map(([valor, { texto }]) => (
                    <option key={valor} value={valor}>
                      {texto}
                    </option>
                  ))}
                </Selector>
              )}
            </Campo>
          </div>
          <Campo
            etiqueta="Quién lo organiza"
            obligatorio
            revisar={revisar('organizador')}
            error={errors.organizador?.message}
          >
            {({ id, describedBy, invalido }) => (
              <EntradaTexto
                id={id}
                aria-describedby={describedBy}
                invalido={invalido}
                {...register('organizador', requerido('Escribe quién organiza el evento'))}
              />
            )}
          </Campo>
          <Campo
            etiqueta="De qué se trata"
            obligatorio
            revisar={revisar('descripcion')}
            ayuda="Qué se hace, a quién va dirigido y cómo se participa."
            error={errors.descripcion?.message}
          >
            {({ id, describedBy, invalido }) => (
              <AreaTexto
                id={id}
                aria-describedby={describedBy}
                invalido={invalido}
                rows={5}
                {...register('descripcion', requerido('Cuéntanos de qué se trata el evento'))}
              />
            )}
          </Campo>
          <Campo
            etiqueta="Requisitos"
            revisar={revisar('requisitos')}
            ayuda="Quién puede participar y qué hace falta: semestre, equipo, documentos."
            error={errors.requisitos?.message}
          >
            {({ id, describedBy, invalido }) => (
              <AreaTexto
                id={id}
                aria-describedby={describedBy}
                invalido={invalido}
                rows={3}
                {...register('requisitos')}
              />
            )}
          </Campo>
        </Bloque>

        <Bloque numero="02" titulo="Cuándo">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo
              etiqueta="Empieza"
              obligatorio
              revisar={revisar('fechaInicio')}
              error={errors.fechaInicio?.message}
            >
              {({ id, describedBy, invalido }) => (
                <EntradaFecha
                  id={id}
                  type="datetime-local"
                  aria-describedby={describedBy}
                  invalido={invalido}
                  {...register('fechaInicio', requerido('Indica cuándo empieza'))}
                />
              )}
            </Campo>
            <Campo
              etiqueta="Termina"
              obligatorio
              revisar={revisar('fechaFin')}
              error={errors.fechaFin?.message}
            >
              {({ id, describedBy, invalido }) => (
                <EntradaFecha
                  id={id}
                  type="datetime-local"
                  aria-describedby={describedBy}
                  invalido={invalido}
                  {...register('fechaFin', {
                    required: 'Indica cuándo termina',
                    validate: (fin, { fechaInicio }) =>
                      !fechaInicio ||
                      fin >= fechaInicio ||
                      'Termina antes de empezar: revisa las fechas',
                  })}
                />
              )}
            </Campo>
          </div>
          <Campo
            etiqueta="Cierre de inscripción"
            revisar={revisar('inscripcionCierra')}
            ayuda="Hasta cuándo se puede inscribir, en hora de Lima. Si lo dejas vacío, hasta que empiece."
            error={errors.inscripcionCierra?.message}
          >
            {({ id, describedBy, invalido }) => (
              <EntradaFecha
                id={id}
                type="datetime-local"
                aria-describedby={describedBy}
                invalido={invalido}
                {...register('inscripcionCierra', {
                  validate: (cierre, { fechaInicio }) =>
                    !cierre ||
                    !fechaInicio ||
                    cierre <= fechaInicio ||
                    'La inscripción tiene que cerrar antes de que empiece',
                })}
              />
            )}
          </Campo>
        </Bloque>

        <Bloque numero="03" titulo="Dónde">
          {modalidad === 'VIRTUAL' ? (
            <p className="text-[14px] text-texto-2">Es en línea: no hace falta sede.</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Campo etiqueta="Sede" revisar={revisar('sede')} error={errors.sede?.message}>
                {({ id, describedBy, invalido }) => (
                  <EntradaTexto
                    id={id}
                    aria-describedby={describedBy}
                    invalido={invalido}
                    {...register('sede')}
                  />
                )}
              </Campo>
              <Campo etiqueta="Ciudad" revisar={revisar('ciudad')} error={errors.ciudad?.message}>
                {({ id, describedBy, invalido }) => (
                  <EntradaTexto
                    id={id}
                    aria-describedby={describedBy}
                    invalido={invalido}
                    {...register('ciudad')}
                  />
                )}
              </Campo>
            </div>
          )}
        </Bloque>

        <Bloque numero="04" titulo="Detalles">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo
              etiqueta="Página oficial"
              revisar={revisar('urlOficial')}
              error={errors.urlOficial?.message}
            >
              {({ id, describedBy, invalido }) => (
                <EntradaTexto
                  id={id}
                  type="url"
                  inputMode="url"
                  placeholder="https://"
                  aria-describedby={describedBy}
                  invalido={invalido}
                  {...register('urlOficial', {
                    pattern: {
                      value: /^https?:\/\/\S+$/,
                      message: 'Escribe el enlace completo, con https://',
                    },
                  })}
                />
              )}
            </Campo>
            <Campo
              etiqueta="Costo en soles"
              revisar={revisar('costo')}
              ayuda="Déjalo vacío si es gratis."
              error={errors.costo?.message}
            >
              {({ id, describedBy, invalido }) => (
                <EntradaTexto
                  id={id}
                  inputMode="decimal"
                  aria-describedby={describedBy}
                  invalido={invalido}
                  className="tabular-nums"
                  {...register('costo', {
                    pattern: {
                      value: /^\d+(\.\d{1,2})?$/,
                      message: 'Escribe solo el número, p. ej. 150',
                    },
                  })}
                />
              )}
            </Campo>
          </div>
          <Campo etiqueta="Premio" revisar={revisar('premio')} error={errors.premio?.message}>
            {({ id, describedBy, invalido }) => (
              <EntradaTexto
                id={id}
                aria-describedby={describedBy}
                invalido={invalido}
                placeholder="p. ej. S/ 3 000 y pasantías"
                {...register('premio')}
              />
            )}
          </Campo>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Casilla texto="Otorga certificado" {...register('otorgaCertificado')} />
            <Casilla texto="Hay que viajar" {...register('requiereViaje')} />
          </div>
        </Bloque>

        <Bloque numero="05" titulo="Portada">
          <EntradaPortada
            onCambio={(archivo) => {
              setPortada(archivo);
              setErrorPortada(undefined);
            }}
            error={errorPortada}
          />
        </Bloque>

        <ErrorEnLinea error={crear.error} />
        <Boton
          type="submit"
          variante="principal"
          icono={Send}
          disabled={enviando}
          className="sm:self-end"
        >
          {subiendo
            ? 'Subiendo la portada…'
            : crear.isPending
              ? 'Publicando…'
              : nacePublicado
                ? 'Publicar'
                : 'Enviar a verificación'}
        </Boton>
      </form>
    </div>
  );
}
