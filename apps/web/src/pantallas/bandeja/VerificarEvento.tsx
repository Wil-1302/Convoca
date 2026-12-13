import type { EventoResumen, FichaEvento } from '@convoca/compartido';
import { BadgeCheck, ExternalLink, PenLine, X } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { useEditarEvento, useEvento, useVerificarEvento } from '../../api/consultas';
import { Boton } from '../../ui/Boton';
import { AreaTexto, Campo, EntradaFecha, EntradaTexto } from '../../ui/Campos';
import { Dialogo } from '../../ui/Dialogo';
import { Bloque, Cargando } from '../../ui/Esqueleto';
import { ErrorEnLinea } from '../../ui/MensajeError';
import { TarjetaEvento } from '../../ui/TarjetaEvento';
import { erroresPorCampo } from '../../utils/errores';

/** datetime-local no tiene zona: lo que se escribe es hora de Lima (UTC-5 todo el anio). */
const aIsoLima = (valor: string): string => `${valor}:00-05:00`;
const aLocalLima = (iso: string): string =>
  new Date(new Date(iso).getTime() - 5 * 3_600_000).toISOString().slice(0, 16);
const vacioANull = (texto: string): string | null => texto.trim() || null;

interface Edicion {
  titulo: string;
  organizador: string;
  descripcion: string;
  urlOficial: string;
  fechaInicio: string;
  fechaFin: string;
  sede: string;
  ciudad: string;
}

/** Corregir lo que el estudiante escribio mal antes de verificar (el evento sigue pendiente). */
function EditarEvento({ ficha, onListo }: { ficha: FichaEvento; onListo: () => void }) {
  const editar = useEditarEvento(ficha.id);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Edicion>({
    defaultValues: {
      titulo: ficha.titulo,
      organizador: ficha.organizador,
      descripcion: ficha.descripcion,
      urlOficial: ficha.urlOficial ?? '',
      fechaInicio: aLocalLima(ficha.fechaInicio),
      fechaFin: aLocalLima(ficha.fechaFin),
      sede: ficha.sede ?? '',
      ciudad: ficha.ciudad ?? '',
    },
  });
  const guardar = handleSubmit(async (f) => {
    try {
      await editar.mutateAsync({
        titulo: f.titulo.trim(),
        organizador: f.organizador.trim(),
        descripcion: f.descripcion.trim(),
        urlOficial: vacioANull(f.urlOficial),
        fechaInicio: aIsoLima(f.fechaInicio),
        fechaFin: aIsoLima(f.fechaFin),
        ...(ficha.modalidad === 'VIRTUAL'
          ? {}
          : { sede: vacioANull(f.sede), ciudad: vacioANull(f.ciudad) }),
      });
      onListo();
    } catch (error) {
      for (const [campo, mensaje] of Object.entries(erroresPorCampo(error))) {
        setError(campo as keyof Edicion, { message: mensaje });
      }
    }
  });
  const requerido = { required: 'Este dato no puede quedar vacío' };
  return (
    <form noValidate onSubmit={(e) => void guardar(e)} className="flex flex-col gap-4">
      <Campo etiqueta="Título" obligatorio error={errors.titulo?.message}>
        {({ id, describedBy, invalido }) => (
          <EntradaTexto
            id={id}
            aria-describedby={describedBy}
            invalido={invalido}
            {...register('titulo', requerido)}
          />
        )}
      </Campo>
      <Campo etiqueta="Organizador" obligatorio error={errors.organizador?.message}>
        {({ id, describedBy, invalido }) => (
          <EntradaTexto
            id={id}
            aria-describedby={describedBy}
            invalido={invalido}
            {...register('organizador', requerido)}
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
              {...register('fechaInicio', requerido)}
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
              {...register('fechaFin', requerido)}
            />
          )}
        </Campo>
      </div>
      {ficha.modalidad !== 'VIRTUAL' && (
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
      <Campo etiqueta="Enlace oficial" error={errors.urlOficial?.message}>
        {({ id, describedBy, invalido }) => (
          <EntradaTexto
            id={id}
            type="url"
            inputMode="url"
            aria-describedby={describedBy}
            invalido={invalido}
            {...register('urlOficial')}
          />
        )}
      </Campo>
      <Campo etiqueta="Descripción" obligatorio error={errors.descripcion?.message}>
        {({ id, describedBy, invalido }) => (
          <AreaTexto
            id={id}
            rows={5}
            aria-describedby={describedBy}
            invalido={invalido}
            {...register('descripcion', requerido)}
          />
        )}
      </Campo>
      <ErrorEnLinea error={editar.error} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Boton variante="fantasma" onClick={onListo}>
          Volver
        </Boton>
        <Boton type="submit" variante="principal" icono={PenLine} disabled={editar.isPending}>
          {editar.isPending ? 'Guardando…' : 'Guardar cambios'}
        </Boton>
      </div>
    </form>
  );
}

function DialogoEditar({
  id,
  abierto,
  onCerrar,
}: {
  id: number;
  abierto: boolean;
  onCerrar: () => void;
}) {
  const ficha = useEvento(id);
  return (
    <Dialogo
      abierto={abierto}
      titulo="Corregir antes de verificar"
      bajada="Arregla lo que esté mal; después lo verificas o no."
      ancho="xl"
      onCerrar={onCerrar}
    >
      {ficha.data ? (
        <EditarEvento ficha={ficha.data} onListo={onCerrar} />
      ) : ficha.isError ? (
        <ErrorEnLinea error={ficha.error} />
      ) : (
        <Cargando etiqueta="Cargando el evento">
          <div className="flex flex-col gap-3">
            <Bloque className="h-11 w-full" />
            <Bloque className="h-11 w-full" />
            <Bloque className="h-28 w-full" />
          </div>
        </Cargando>
      )}
    </Dialogo>
  );
}

function DialogoRechazar({
  evento,
  abierto,
  onCerrar,
}: {
  evento: EventoResumen;
  abierto: boolean;
  onCerrar: () => void;
}) {
  const verificar = useVerificarEvento();
  const [motivo, setMotivo] = useState('');
  const [falta, setFalta] = useState(false);
  return (
    <Dialogo
      abierto={abierto}
      titulo="No publicar este evento"
      bajada="Quien lo publicó recibe el motivo en un aviso y por correo."
      onCerrar={onCerrar}
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!motivo.trim()) {
            setFalta(true);
            return;
          }
          verificar.mutate({ id: evento.id, motivo: motivo.trim() }, { onSuccess: onCerrar });
        }}
      >
        <Campo
          etiqueta="¿Por qué no se publica?"
          obligatorio
          htmlFor={`motivo-${evento.id}`}
          error={falta ? 'Escribe el motivo: quien lo publicó lo leerá.' : undefined}
        >
          {({ id, describedBy, invalido }) => (
            <AreaTexto
              id={id}
              rows={3}
              autoFocus
              value={motivo}
              aria-describedby={describedBy}
              invalido={invalido}
              onChange={(e) => {
                setMotivo(e.target.value);
                setFalta(false);
              }}
            />
          )}
        </Campo>
        <ErrorEnLinea error={verificar.error} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Boton variante="fantasma" onClick={onCerrar}>
            Volver
          </Boton>
          <Boton type="submit" variante="rechazar" icono={X} disabled={verificar.isPending}>
            No publicar
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}

/**
 * Un evento por verificar, tal como se vera en la cartelera (la misma tarjeta, con su
 * portada), y las tres salidas: verificar, corregir antes o no publicarlo con un motivo.
 */
export function VerificarEvento({ evento }: { evento: EventoResumen }) {
  const verificar = useVerificarEvento();
  const [dialogo, setDialogo] = useState<'editar' | 'rechazar' | null>(null);
  const cerrar = () => {
    setDialogo(null);
  };
  return (
    <article className="flex flex-col gap-3 rounded-tarjeta border border-borde bg-superficie p-3 sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="font-cifra text-[11px] tracking-[0.08em] text-texto-2 uppercase">
          Así se verá en la cartelera
        </p>
        <Link
          to={`/eventos/${evento.id}`}
          className="inline-flex min-h-11 items-center gap-1.5 text-[13px] text-texto-2 hover:text-texto"
        >
          Ficha completa
          <ExternalLink aria-hidden className="size-3.5" />
        </Link>
      </div>
      <TarjetaEvento evento={evento} />
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <Boton
          variante="aprobar"
          icono={BadgeCheck}
          disabled={verificar.isPending}
          onClick={() => {
            verificar.mutate({ id: evento.id });
          }}
          className="col-span-2 sm:flex-1"
        >
          {verificar.isPending ? 'Verificando…' : 'Verificar y publicar'}
        </Boton>
        <Boton
          variante="secundario"
          icono={PenLine}
          onClick={() => {
            setDialogo('editar');
          }}
        >
          Corregir
        </Boton>
        <Boton
          variante="rechazar"
          icono={X}
          onClick={() => {
            setDialogo('rechazar');
          }}
        >
          No publicar
        </Boton>
      </div>
      <ErrorEnLinea error={verificar.error} />
      {dialogo === 'editar' && <DialogoEditar id={evento.id} abierto onCerrar={cerrar} />}
      {dialogo === 'rechazar' && <DialogoRechazar evento={evento} abierto onCerrar={cerrar} />}
    </article>
  );
}
