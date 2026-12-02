import type { Campo as CampoTramite, DetalleSolicitud, EditarSolicitud } from '@convoca/compartido';
import { AlertCircle, RotateCcw, Send } from 'lucide-react';
import { useState, type FocusEvent } from 'react';
import { useForm, type Path } from 'react-hook-form';
import {
  useCartelera,
  useDocentes,
  useEnviarSolicitud,
  useGuardarSolicitud,
  useSubirAdjunto,
} from '../api/consultas';
import { Boton } from '../ui/Boton';
import {
  AreaTexto,
  Campo,
  Casilla,
  EntradaArchivo,
  EntradaFecha,
  EntradaTexto,
  Selector,
} from '../ui/Campos';
import { ErrorEnLinea } from '../ui/MensajeError';
import { erroresPorCampo, mensajeDeError } from '../utils/errores';
import { hoyEnLima, nombre } from '../utils/formato';
import { Participantes } from './Participantes';
import {
  COLUMNAS,
  esTextoLargo,
  pideDocente,
  validarColumnas,
  validarDatos,
  valorDeColumna,
  valorDeDatos,
  valoresIniciales,
  type CampoColumna,
  type ValoresFormulario,
} from './valores';

/**
 * Formulario de una solicitud, armado desde el esquemaCampos de su tipo. Valida con
 * construirEsquemaDatos de @convoca/compartido: el mismo esquema que usa la API.
 *
 * Guarda el borrador campo por campo: un texto al salir de el, una seleccion o una fecha
 * al cambiarla, un archivo al elegirlo (el PATCH de la API mezcla `datos`). Al enviar se
 * valida todo, se guarda lo que falte y se envia (o se reenvia, si estaba OBSERVADA).
 */
export function FormularioDinamico({ detalle }: { detalle: DetalleSolicitud }) {
  const campos = detalle.tipo.esquemaCampos;
  const reenviar = detalle.estado === 'OBSERVADA';
  const guardar = useGuardarSolicitud(detalle.id);
  const enviar = useEnviarSolicitud(detalle.id);
  const subir = useSubirAdjunto(detalle.id);
  const docentes = useDocentes(pideDocente(detalle));
  const eventos = useCartelera({ desde: hoyEnLima() });

  // El formulario se monta con key={detalle.id}: los valores iniciales son los del detalle
  // al abrirlo. Despues, el "valor por defecto" de cada campo es lo ultimo guardado en la
  // API (resetField lo mueve), asi que un campo con cambios es uno sin guardar.
  const [iniciales] = useState(() => valoresIniciales(detalle));
  const [guardados, setGuardados] = useState<Set<string>>(new Set());
  const [subiendo, setSubiendo] = useState<string | null>(null);
  const [erroresArchivo, setErroresArchivo] = useState<Record<string, string>>({});
  const [resumen, setResumen] = useState<string | null>(null);
  const [errorEnvio, setErrorEnvio] = useState<unknown>(null);

  const { register, getValues, setError, clearErrors, resetField, formState } =
    useForm<ValoresFormulario>({
      defaultValues: iniciales,
    });
  const errores = formState.errors;

  const marcar = (clave: string, guardado: boolean) => {
    setGuardados((previos) => {
      const nuevos = new Set(previos);
      if (guardado) nuevos.add(clave);
      else nuevos.delete(clave);
      return nuevos;
    });
  };

  /** Lo ultimo guardado de un campo (su valor por defecto en el formulario). */
  const guardadoDe = (ruta: Path<ValoresFormulario>): unknown => {
    const [raiz, clave] = ruta.split('.');
    const defecto = formState.defaultValues;
    return clave !== undefined ? defecto?.datos?.[clave] : defecto?.[raiz as CampoColumna];
  };
  const sinGuardar = (ruta: Path<ValoresFormulario>): boolean =>
    guardadoDe(ruta) !== getValues(ruta);

  /** Guarda un campo si cambio desde lo ultimo guardado y es valido. */
  async function guardarCampo(ruta: Path<ValoresFormulario>) {
    const valor = getValues(ruta);
    const [, clave] = ruta.split('.');
    if (!sinGuardar(ruta)) return;
    let cambios: EditarSolicitud;
    if (clave !== undefined) {
      const campo = campos.find((c) => c.clave === clave);
      if (!campo) return;
      const convertido = valorDeDatos(campo, valor as string | boolean);
      const error = validarDatos(campos, { [clave]: convertido }, { completo: false })[clave];
      if (error) {
        setError(ruta, { message: error });
        return;
      }
      cambios = { datos: { [clave]: convertido } };
    } else {
      const columna = ruta as CampoColumna;
      cambios = { [columna]: valorDeColumna(columna, valor as string) };
    }
    clearErrors(ruta);
    try {
      await guardar.mutateAsync(cambios);
      resetField(ruta, { defaultValue: valor });
      marcar(ruta, true);
    } catch (error) {
      setError(ruta, { message: erroresPorCampo(error)[clave ?? ruta] ?? mensajeDeError(error) });
    }
  }

  /** register con guardado: al salir (textos) o al cambiar (el resto). */
  function conGuardado(ruta: Path<ValoresFormulario>, alCambiar = false) {
    const registro = register(ruta, {
      onChange: () => {
        marcar(ruta, false);
        if (alCambiar) void guardarCampo(ruta);
      },
    });
    return alCambiar
      ? registro
      : {
          ...registro,
          onBlur: async (e: FocusEvent<HTMLElement>) => {
            await registro.onBlur(e);
            await guardarCampo(ruta);
          },
        };
  }

  function elegirArchivo(campo: CampoTramite, archivo: File) {
    setErroresArchivo(({ [campo.clave]: _, ...resto }) => resto);
    setSubiendo(campo.clave);
    subir.mutate(
      { campo: campo.clave, archivo },
      {
        onSuccess: () => {
          marcar(`datos.${campo.clave}`, true);
        },
        onError: (error) => {
          setErroresArchivo((e) => ({ ...e, [campo.clave]: mensajeDeError(error) }));
        },
        onSettled: () => {
          setSubiendo(null);
        },
      },
    );
  }

  function quitarArchivo(campo: CampoTramite) {
    guardar.mutate({ datos: { [campo.clave]: null } });
  }

  async function alEnviar() {
    setResumen(null);
    setErrorEnvio(null);
    const valores = getValues();

    // 1. Validar todo con el mismo esquema que la API.
    const datos: Record<string, unknown> = {};
    for (const campo of campos) {
      datos[campo.clave] =
        campo.tipo === 'archivo'
          ? (detalle.datos[campo.clave] ?? null)
          : valorDeDatos(campo, valores.datos[campo.clave]);
    }
    const erroresDatos = validarDatos(campos, datos, { completo: true });
    const erroresColumnas = validarColumnas(detalle, valores);
    for (const [clave, mensaje] of Object.entries(erroresDatos)) {
      const campo = campos.find((c) => c.clave === clave);
      if (campo?.tipo === 'archivo') setErroresArchivo((e) => ({ ...e, [clave]: mensaje }));
      else setError(`datos.${clave}`, { message: mensaje });
    }
    for (const [columna, mensaje] of Object.entries(erroresColumnas)) {
      setError(columna as CampoColumna, { message: mensaje });
    }
    const faltan = Object.keys(erroresDatos).length + Object.keys(erroresColumnas).length;
    if (faltan > 0) {
      setResumen(
        faltan === 1
          ? 'Te falta completar un campo. Lo marcamos en rojo.'
          : `Te faltan ${faltan} campos. Los marcamos en rojo.`,
      );
      document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }

    // 2. Guardar lo que aun no se guardo (el ultimo campo puede no haber perdido el foco).
    const cambios: EditarSolicitud = {};
    const pendientes: Record<string, unknown> = {};
    const rutas: Path<ValoresFormulario>[] = [];
    for (const campo of campos) {
      const ruta = `datos.${campo.clave}` as Path<ValoresFormulario>;
      if (campo.tipo === 'archivo' || !sinGuardar(ruta)) continue;
      pendientes[campo.clave] = valorDeDatos(campo, valores.datos[campo.clave]);
      rutas.push(ruta);
    }
    if (Object.keys(pendientes).length > 0) cambios.datos = pendientes;
    for (const columna of COLUMNAS) {
      if (!sinGuardar(columna)) continue;
      Object.assign(cambios, { [columna]: valorDeColumna(columna, valores[columna]) });
      rutas.push(columna);
    }

    try {
      if (Object.keys(cambios).length > 0) await guardar.mutateAsync(cambios);
      for (const ruta of rutas) resetField(ruta, { defaultValue: getValues(ruta) });
      // 3. Enviar.
      await enviar.mutateAsync();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      for (const [clave, mensaje] of Object.entries(erroresPorCampo(error))) {
        const ruta = (COLUMNAS as string[]).includes(clave) ? clave : `datos.${clave}`;
        setError(ruta as Path<ValoresFormulario>, { message: mensaje });
      }
      setErrorEnvio(error);
    }
  }

  // Solo los eventos de los tipos desde los que se pide este tramite (dato del tipo).
  const eventosDisponibles = (eventos.data?.pages.flatMap((p) => p.eventos) ?? []).filter((e) =>
    detalle.tipo.tiposEvento.includes(e.tipo),
  );
  const pideEvento = detalle.tipo.requiereEvento || detalle.tipo.tiposEvento.length > 0;
  const errorDe = (ruta: string): string | undefined => {
    const [, clave] = ruta.split('.');
    if (clave !== undefined) return errores.datos?.[clave]?.message;
    return errores[ruta as CampoColumna]?.message;
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void alEnviar();
      }}
      className="flex flex-col gap-6"
    >
      {/* Lo que gobierna el tramite: evento, docente, fechas y monto (columnas). */}
      {(pideEvento ||
        pideDocente(detalle) ||
        detalle.tipo.pideFechas ||
        detalle.tipo.permiteMonto) && (
        <fieldset className="flex min-w-0 flex-col gap-4">
          <legend className="mb-3 font-titulo text-[18px] font-semibold">Lo básico</legend>
          {pideEvento && (
            <Campo
              etiqueta="Evento"
              obligatorio={detalle.tipo.requiereEvento}
              error={errorDe('eventoId')}
              guardado={guardados.has('eventoId')}
            >
              {({ id, describedBy, invalido }) => (
                <Selector
                  id={id}
                  aria-describedby={describedBy}
                  invalido={invalido}
                  {...conGuardado('eventoId', true)}
                >
                  <option value="">
                    {detalle.tipo.requiereEvento ? 'Elige el evento' : 'Ninguno'}
                  </option>
                  {/* Lo guardado va primero y fijo: si su <option> se quitara y volviera al
                      cargar la lista, el select perderia la seleccion. */}
                  {detalle.evento && (
                    <option value={detalle.evento.id}>{detalle.evento.titulo}</option>
                  )}
                  {eventosDisponibles
                    .filter((e) => e.id !== detalle.evento?.id)
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.titulo}
                      </option>
                    ))}
                </Selector>
              )}
            </Campo>
          )}
          {pideDocente(detalle) && (
            <Campo
              etiqueta="Docente responsable"
              obligatorio
              ayuda="Firma el primer paso de tu solicitud."
              error={errorDe('docenteResponsableId')}
              guardado={guardados.has('docenteResponsableId')}
            >
              {({ id, describedBy, invalido }) => (
                <Selector
                  id={id}
                  aria-describedby={describedBy}
                  invalido={invalido}
                  {...conGuardado('docenteResponsableId', true)}
                >
                  <option value="">
                    {docentes.isPending ? 'Cargando docentes…' : 'Elige a tu docente'}
                  </option>
                  {detalle.docenteResponsable && (
                    <option value={detalle.docenteResponsable.id}>
                      {nombre(detalle.docenteResponsable)}
                    </option>
                  )}
                  {docentes.data
                    ?.filter((d) => d.id !== detalle.docenteResponsable?.id)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {nombre(d)}
                      </option>
                    ))}
                </Selector>
              )}
            </Campo>
          )}
          {detalle.tipo.pideFechas && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Campo
                etiqueta="Desde (salida)"
                obligatorio
                ayuda="Primer día que no asistes a clases."
                error={errorDe('fechaSalida')}
                guardado={guardados.has('fechaSalida')}
              >
                {({ id, describedBy, invalido }) => (
                  <EntradaFecha
                    id={id}
                    aria-describedby={describedBy}
                    invalido={invalido}
                    {...conGuardado('fechaSalida', true)}
                  />
                )}
              </Campo>
              <Campo
                etiqueta="Hasta (retorno)"
                obligatorio
                ayuda="Último día que no asistes."
                error={errorDe('fechaRetorno')}
                guardado={guardados.has('fechaRetorno')}
              >
                {({ id, describedBy, invalido }) => (
                  <EntradaFecha
                    id={id}
                    aria-describedby={describedBy}
                    invalido={invalido}
                    {...conGuardado('fechaRetorno', true)}
                  />
                )}
              </Campo>
            </div>
          )}
          {detalle.tipo.permiteMonto && (
            <Campo
              etiqueta="Monto que solicitas (S/)"
              obligatorio
              error={errorDe('montoSolicitado')}
              guardado={guardados.has('montoSolicitado')}
            >
              {({ id, describedBy, invalido }) => (
                <EntradaTexto
                  id={id}
                  inputMode="decimal"
                  aria-describedby={describedBy}
                  invalido={invalido}
                  className="tabular-nums"
                  {...conGuardado('montoSolicitado')}
                />
              )}
            </Campo>
          )}
        </fieldset>
      )}

      <fieldset className="flex min-w-0 flex-col gap-4">
        <legend className="mb-3 font-titulo text-[18px] font-semibold">Lo que te piden</legend>
        {campos.map((campo) => {
          const ruta = `datos.${campo.clave}` as Path<ValoresFormulario>;
          if (campo.tipo === 'archivo') {
            const documentoId = detalle.datos[campo.clave];
            const documento = detalle.documentos.find((d) => d.id === documentoId);
            const nombreActual = documento ? (documento.nombreArchivo ?? 'Archivo adjunto') : null;
            const error = erroresArchivo[campo.clave];
            return (
              <Campo
                key={campo.clave}
                etiqueta={campo.etiqueta}
                obligatorio={campo.obligatorio}
                ayuda="PDF o imagen, hasta 10 MB."
                error={error}
                guardado={guardados.has(ruta) && !error}
              >
                {({ id, describedBy, invalido }) => (
                  <EntradaArchivo
                    id={id}
                    nombreActual={nombreActual}
                    subiendo={subiendo === campo.clave}
                    invalido={invalido}
                    describedBy={describedBy}
                    onElegir={(archivo) => {
                      elegirArchivo(campo, archivo);
                    }}
                    onQuitar={
                      campo.obligatorio
                        ? undefined
                        : () => {
                            quitarArchivo(campo);
                          }
                    }
                  />
                )}
              </Campo>
            );
          }
          if (campo.tipo === 'booleano') {
            return (
              <div key={campo.clave} className="flex flex-col gap-1.5">
                <Casilla texto={campo.etiqueta} {...conGuardado(ruta, true)} />
                {errorDe(ruta) && (
                  <p className="flex items-center gap-1.5 text-[13px] text-rechazado">
                    <AlertCircle aria-hidden className="size-4" />
                    {errorDe(ruta)}
                  </p>
                )}
              </div>
            );
          }
          return (
            <Campo
              key={campo.clave}
              etiqueta={campo.etiqueta}
              obligatorio={campo.obligatorio}
              error={errorDe(ruta)}
              guardado={guardados.has(ruta)}
            >
              {({ id, describedBy, invalido }) => {
                const comunes = { id, 'aria-describedby': describedBy, invalido };
                switch (campo.tipo) {
                  case 'seleccion':
                    return (
                      <Selector {...comunes} {...conGuardado(ruta, true)}>
                        <option value="">Elige una opción</option>
                        {campo.opciones?.map((o) => (
                          <option key={o.valor} value={o.valor}>
                            {o.etiqueta}
                          </option>
                        ))}
                      </Selector>
                    );
                  case 'fecha':
                    return <EntradaFecha {...comunes} {...conGuardado(ruta, true)} />;
                  case 'numero':
                    return (
                      <EntradaTexto
                        {...comunes}
                        inputMode="decimal"
                        className="tabular-nums"
                        {...conGuardado(ruta)}
                      />
                    );
                  default:
                    return esTextoLargo(campo) ? (
                      <AreaTexto {...comunes} rows={3} {...conGuardado(ruta)} />
                    ) : (
                      <EntradaTexto {...comunes} {...conGuardado(ruta)} />
                    );
                }
              }}
            </Campo>
          );
        })}
      </fieldset>

      {detalle.tipo.esGrupal && (
        <fieldset className="flex min-w-0 flex-col gap-3">
          <legend className="mb-3 font-titulo text-[18px] font-semibold">Quiénes van</legend>
          <Participantes detalle={detalle} editable />
        </fieldset>
      )}

      <div className="flex flex-col gap-3 border-t border-tinta/12 pt-4">
        {resumen && (
          <p role="alert" className="flex items-start gap-2 text-[14px] text-rechazado">
            <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
            {resumen}
          </p>
        )}
        <ErrorEnLinea error={errorEnvio} />
        <p className="text-[13px] text-tinta/70" aria-live="polite">
          {guardar.isPending ? 'Guardando…' : 'Tu borrador se guarda solo mientras escribes.'}
        </p>
        <Boton
          type="submit"
          variante="principal"
          icono={reenviar ? RotateCcw : Send}
          disabled={enviar.isPending || subiendo !== null}
          className="sm:self-end"
        >
          {enviar.isPending
            ? 'Enviando…'
            : reenviar
              ? 'Reenviar con las correcciones'
              : 'Enviar solicitud'}
        </Boton>
      </div>
    </form>
  );
}
