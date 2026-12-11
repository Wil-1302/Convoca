import type { ModalidadEvento, TipoEvento } from '@convoca/compartido';
import { ArrowLeft, Send } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { useCrearEvento } from '../api/consultas';
import { useSesion } from '../session/useSesion';
import { Boton } from '../ui/Boton';
import { AreaTexto, Campo, Casilla, EntradaFecha, EntradaTexto, Selector } from '../ui/Campos';
import { MODALIDADES, TIPOS_EVENTO } from '../ui/catalogos';
import { Encabezado } from '../ui/Encabezado';
import { ErrorEnLinea } from '../ui/MensajeError';
import { erroresPorCampo } from '../utils/errores';

interface Formulario {
  titulo: string;
  tipo: TipoEvento | '';
  modalidad: ModalidadEvento | '';
  organizador: string;
  descripcion: string;
  fechaInicio: string; // "AAAA-MM-DDTHH:MM" de Lima (datetime-local)
  fechaFin: string;
  sede: string;
  ciudad: string;
  urlOficial: string;
  costo: string;
  otorgaCertificado: boolean;
  requiereViaje: boolean;
}

/** datetime-local no tiene zona: lo que se escribe es hora de Lima (UTC-5 todo el anio). */
const aIsoLima = (valor: string): string => `${valor}:00-05:00`;
const vacioANull = (valor: string): string | null => valor.trim() || null;

/**
 * Publicar un evento. El de un estudiante queda PENDIENTE hasta que dirección lo verifica;
 * el de un docente, promotor o director nace verificado (lo decide la API).
 */
export function EventoNuevo() {
  const navegar = useNavigate();
  const crear = useCrearEvento();
  const { tieneRol } = useSesion();
  const nacePublicado = tieneRol('PROMOTOR', 'DOCENTE', 'DIRECTOR');
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors },
  } = useForm<Formulario>({
    defaultValues: {
      titulo: '',
      tipo: '',
      modalidad: '',
      organizador: '',
      descripcion: '',
      fechaInicio: '',
      fechaFin: '',
      sede: '',
      ciudad: '',
      urlOficial: '',
      costo: '',
      otorgaCertificado: false,
      requiereViaje: false,
    },
  });
  const modalidad = useWatch({ control, name: 'modalidad' });

  const enviar = handleSubmit(async (f) => {
    if (f.tipo === '' || f.modalidad === '') return;
    try {
      const evento = await crear.mutateAsync({
        titulo: f.titulo.trim(),
        tipo: f.tipo,
        modalidad: f.modalidad,
        organizador: f.organizador.trim(),
        descripcion: f.descripcion.trim(),
        fechaInicio: aIsoLima(f.fechaInicio),
        fechaFin: aIsoLima(f.fechaFin),
        sede: f.modalidad === 'VIRTUAL' ? null : vacioANull(f.sede),
        ciudad: f.modalidad === 'VIRTUAL' ? null : vacioANull(f.ciudad),
        urlOficial: vacioANull(f.urlOficial),
        costo: f.costo.trim() ? Number(f.costo) : null,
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

  return (
    <div className="mx-auto max-w-2xl">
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

      <form
        onSubmit={(e) => void enviar(e)}
        noValidate
        className="flex flex-col gap-4 rounded-tarjeta border border-borde bg-superficie p-4 sm:p-6"
      >
        <Campo etiqueta="Nombre del evento" obligatorio error={errors.titulo?.message}>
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
          <Campo etiqueta="Tipo" obligatorio error={errors.tipo?.message}>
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
          <Campo etiqueta="Modalidad" obligatorio error={errors.modalidad?.message}>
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
        <Campo etiqueta="Quién lo organiza" obligatorio error={errors.organizador?.message}>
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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo etiqueta="Empieza" obligatorio error={errors.fechaInicio?.message}>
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
          <Campo etiqueta="Termina" obligatorio error={errors.fechaFin?.message}>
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
        {modalidad !== 'VIRTUAL' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo etiqueta="Sede" error={errors.sede?.message}>
              {({ id, describedBy, invalido }) => (
                <EntradaTexto
                  id={id}
                  aria-describedby={describedBy}
                  invalido={invalido}
                  {...register('sede')}
                />
              )}
            </Campo>
            <Campo etiqueta="Ciudad" error={errors.ciudad?.message}>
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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo etiqueta="Página oficial" error={errors.urlOficial?.message}>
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Casilla texto="Otorga certificado" {...register('otorgaCertificado')} />
          <Casilla texto="Hay que viajar" {...register('requiereViaje')} />
        </div>
        <ErrorEnLinea error={crear.error} />
        <Boton
          type="submit"
          variante="principal"
          icono={Send}
          disabled={crear.isPending}
          className="sm:self-end"
        >
          {crear.isPending ? 'Publicando…' : nacePublicado ? 'Publicar' : 'Enviar a verificación'}
        </Boton>
      </form>
    </div>
  );
}
