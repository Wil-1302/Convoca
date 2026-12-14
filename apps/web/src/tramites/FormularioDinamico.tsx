import {
  muestraClasesAfectadas,
  type Campo as CampoTramite,
  type DetalleSolicitud,
  type DocumentoSolicitud,
  type EditarSolicitud,
} from '@convoca/compartido';
import { AlertCircle, ArrowLeft, ArrowRight, PenLine, RotateCcw, Send } from 'lucide-react';
import { useEffect, useRef, useState, type FocusEvent, type ReactNode } from 'react';
import { useForm, type Path } from 'react-hook-form';
import {
  useDocentes,
  useEnviarSolicitud,
  useGuardarSolicitud,
  useSubirAdjunto,
} from '../api/consultas';
import { solicitudes } from '../api/endpoints';
import type { VistaPrevia } from '../ui/AdjuntoDocumento';
import { AdjuntoDocumento } from '../ui/AdjuntoDocumento';
import { BarraAccion } from '../ui/BarraAccion';
import { Boton } from '../ui/Boton';
import {
  AreaTexto,
  Campo,
  Casilla,
  EntradaFecha,
  EntradaTexto,
  MarcaPorCorregir,
  Selector,
} from '../ui/Campos';
import { EstadoGuardado } from '../ui/EstadoGuardado';
import { ErrorEnLinea } from '../ui/MensajeError';
import { Pasos } from '../ui/Pasos';
import type { OpcionBuscable } from '../ui/SelectorBuscable';
import { erroresPorCampo, mensajeDeError } from '../utils/errores';
import { fechaCorta, nombre, rangoFechas } from '../utils/formato';
import { BuscarEvento } from './BuscarEvento';
import { ClasesAfectadas } from './ClasesAfectadas';
import { NOMBRE_PASO, pasosDelFormulario, type PasoFormulario } from './pasos';
import { Participantes } from './Participantes';
import { Respuestas } from './Respuestas';
import { useAutoguardado } from './useAutoguardado';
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

const esArchivo = (c: CampoTramite) => c.tipo === 'archivo';

/**
 * Vista previa de un documento ya subido: se baja con la sesion. El archivo recien elegido no
 * pasa por aqui (su vista previa sale del propio archivo, ver `elegirArchivo`).
 */
function useVistaRemota(
  solicitudId: number,
  documento: DocumentoSolicitud | undefined,
): VistaPrevia | null {
  const [remota, setRemota] = useState<{ id: number; vista: VistaPrevia } | null>(null);
  const documentoId = documento?.id;
  const mime = documento?.tipoMime;
  useEffect(() => {
    if (documentoId === undefined) return;
    let vigente = true;
    let url: string | null = null;
    solicitudes
      .descargarAdjunto(solicitudId, documentoId)
      .then((blob) => {
        if (!vigente) return;
        url = URL.createObjectURL(blob);
        const tipo = (mime ?? blob.type) === 'application/pdf' ? 'pdf' : 'imagen';
        setRemota({ id: documentoId, vista: { url, tipo } });
      })
      .catch(() => {
        // Sin vista previa: el nombre del archivo basta para saber que esta.
      });
    return () => {
      vigente = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [solicitudId, documentoId, mime]);
  return remota !== null && remota.id === documentoId ? remota.vista : null;
}

/** Un archivo elegido en este navegador, con su vista previa (URL del propio archivo). */
interface ArchivoLocal {
  archivo: File;
  vista: VistaPrevia;
}

function CampoDocumento({
  detalle,
  campo,
  local,
  progreso,
  error,
  guardado,
  observado,
  onElegir,
  onQuitar,
}: {
  detalle: DetalleSolicitud;
  campo: CampoTramite;
  local: ArchivoLocal | undefined;
  progreso: number | null;
  error: string | undefined;
  guardado: boolean;
  observado: boolean;
  onElegir: (archivo: File) => void;
  onQuitar: (() => void) | undefined;
}) {
  const documentoId = detalle.datos[campo.clave];
  const documento = detalle.documentos.find((d) => d.id === documentoId);
  const remota = useVistaRemota(detalle.id, local ? undefined : documento);
  const vista = local?.vista ?? remota;
  const nombreActual =
    local?.archivo.name ?? (documento ? (documento.nombreArchivo ?? 'Archivo adjunto') : null);
  return (
    <Campo
      etiqueta={campo.etiqueta}
      obligatorio={campo.obligatorio}
      error={error}
      guardado={guardado && !error}
      observado={observado}
    >
      {({ id, describedBy, invalido }) => (
        <AdjuntoDocumento
          id={id}
          nombre={nombreActual}
          tamanoBytes={local?.archivo.size ?? documento?.tamanoBytes ?? null}
          vistaPrevia={vista}
          progreso={progreso}
          invalido={invalido}
          describedBy={describedBy}
          onElegir={onElegir}
          onQuitar={onQuitar}
        />
      )}
    </Campo>
  );
}

/** Una seccion de la revision, con su «Editar» que vuelve a ese paso. */
function Bloque({
  titulo,
  onEditar,
  children,
}: {
  titulo: string;
  onEditar?: () => void;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2 rounded-control border border-borde bg-elevada p-3 sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[16px]">{titulo}</h3>
        {onEditar && (
          <Boton variante="fantasma" icono={PenLine} onClick={onEditar}>
            Editar
          </Boton>
        )}
      </div>
      {children}
    </section>
  );
}

/**
 * Formulario de una solicitud, en pasos (datos, participantes, documentos y revision) que
 * salen de su tipo: si no es grupal o no pide archivos, ese paso no aparece. Valida con
 * construirEsquemaDatos de @convoca/compartido, el mismo esquema que usa la API.
 *
 * Guarda solo, campo por campo (un texto al salir de el; una seleccion, una fecha o un archivo
 * al cambiarlo) y lo dice: «Guardado hace 5 s». Sin conexion, lo encola y reintenta. Pasar al
 * paso siguiente valida y guarda lo de este paso. La revision muestra todo, con las clases que
 * se pierden calculadas con lo guardado, y envia (o reenvia, si estaba OBSERVADA).
 */
export function FormularioDinamico({
  detalle,
  pasoInicial,
  onListo,
}: {
  detalle: DetalleSolicitud;
  /** Donde abre (p. ej. «Corregir» lleva al paso de la observacion). */
  pasoInicial?: PasoFormulario | undefined;
  /** Al enviar o reenviar con exito. */
  onListo?: () => void;
}) {
  const campos = detalle.tipo.esquemaCampos;
  // Lo que marco quien observo: resaltado mientras se corrige.
  const marcados = new Set(
    detalle.estado === 'OBSERVADA'
      ? (detalle.firmas.filter((f) => f.decision === 'OBSERVADA').at(-1)?.camposObservados ?? [])
      : [],
  );
  const reenviar = detalle.estado === 'OBSERVADA';
  const pasos = pasosDelFormulario(detalle.tipo);
  const [indice, setIndice] = useState(() =>
    Math.max(0, pasoInicial ? pasos.indexOf(pasoInicial) : 0),
  );
  const paso = pasos[indice] ?? 'revision';
  const arriba = useRef<HTMLDivElement>(null);

  const guardarApi = useGuardarSolicitud(detalle.id);
  const autoguardado = useAutoguardado((cambios) => guardarApi.mutateAsync(cambios));
  const enviar = useEnviarSolicitud(detalle.id);
  const subir = useSubirAdjunto(detalle.id);
  const docentes = useDocentes(pideDocente(detalle));
  const tiposEvento = detalle.tipo.tiposEvento;

  // Los valores iniciales son los del detalle al abrirlo. Despues, el "valor por defecto" de
  // cada campo es lo ultimo guardado en la API (resetField lo mueve), asi que un campo con
  // cambios es uno sin guardar.
  const [iniciales] = useState(() => valoresIniciales(detalle));
  const [guardados, setGuardados] = useState<Set<string>>(new Set());
  const [locales, setLocales] = useState<Record<string, ArchivoLocal>>({});
  // Las URL de las vistas previas locales se liberan al salir.
  const urlsLocales = useRef<string[]>([]);
  useEffect(
    () => () => {
      for (const url of urlsLocales.current) URL.revokeObjectURL(url);
    },
    [],
  );
  const [progreso, setProgreso] = useState<Record<string, number>>({});
  const [erroresArchivo, setErroresArchivo] = useState<Record<string, string>>({});
  const [resumen, setResumen] = useState<string | null>(null);
  const [errorEnvio, setErrorEnvio] = useState<unknown>(null);
  const [eventoElegido, setEventoElegido] = useState<OpcionBuscable | null>(() =>
    detalle.evento
      ? {
          id: detalle.evento.id,
          titulo: detalle.evento.titulo,
          detalle: rangoFechas(detalle.evento.fechaInicio, detalle.evento.fechaFin),
        }
      : null,
  );

  const { register, getValues, setValue, setError, clearErrors, resetField, formState } =
    useForm<ValoresFormulario>({ defaultValues: iniciales });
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
      if ((await autoguardado.guardar(cambios)) === 'guardado') {
        resetField(ruta, { defaultValue: valor });
        marcar(ruta, true);
      }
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

  function elegirEvento(opcion: OpcionBuscable | null) {
    setEventoElegido(opcion);
    setValue('eventoId', opcion ? String(opcion.id) : '');
    marcar('eventoId', false);
    void guardarCampo('eventoId');
  }

  function elegirArchivo(campo: CampoTramite, archivo: File) {
    setErroresArchivo(({ [campo.clave]: _, ...resto }) => resto);
    const url = URL.createObjectURL(archivo);
    urlsLocales.current.push(url);
    const vista: VistaPrevia = {
      url,
      tipo: archivo.type === 'application/pdf' ? 'pdf' : 'imagen',
    };
    setLocales((l) => ({ ...l, [campo.clave]: { archivo, vista } }));
    setProgreso((p) => ({ ...p, [campo.clave]: 0 }));
    subir.mutate(
      {
        campo: campo.clave,
        archivo,
        alAvanzar: (f) => {
          setProgreso((p) => ({ ...p, [campo.clave]: f }));
        },
      },
      {
        onSuccess: () => {
          marcar(`datos.${campo.clave}`, true);
        },
        onError: (error) => {
          // La API lo rechazo (por sus bytes, por tamano): no queda como elegido.
          setLocales(({ [campo.clave]: _, ...resto }) => resto);
          setErroresArchivo((e) => ({ ...e, [campo.clave]: mensajeDeError(error) }));
        },
        onSettled: () => {
          setProgreso(({ [campo.clave]: _, ...resto }) => resto);
        },
      },
    );
  }

  function quitarArchivo(campo: CampoTramite) {
    setLocales(({ [campo.clave]: _, ...resto }) => resto);
    void autoguardado.guardar({ datos: { [campo.clave]: null } }).catch((error: unknown) => {
      setErroresArchivo((e) => ({ ...e, [campo.clave]: mensajeDeError(error) }));
    });
  }

  /** Errores de un paso (o de todos), marcados en sus campos. Devuelve cuantos hay. */
  function validarPaso(cual: PasoFormulario | 'todo'): number {
    const valores = getValues();
    const deDatos = cual === 'todo' || cual === 'datos';
    const deDocumentos = cual === 'todo' || cual === 'documentos';
    const datos: Record<string, unknown> = {};
    const revisados = campos.filter((c) => (esArchivo(c) ? deDocumentos : deDatos));
    for (const campo of revisados) {
      datos[campo.clave] = esArchivo(campo)
        ? (detalle.datos[campo.clave] ?? null)
        : valorDeDatos(campo, valores.datos[campo.clave]);
    }
    const erroresDatos = validarDatos(revisados, datos, { completo: true });
    const erroresColumnas = deDatos ? validarColumnas(detalle, valores) : {};
    for (const [clave, mensaje] of Object.entries(erroresDatos)) {
      const campo = campos.find((c) => c.clave === clave);
      if (campo && esArchivo(campo)) setErroresArchivo((e) => ({ ...e, [clave]: mensaje }));
      else setError(`datos.${clave}`, { message: mensaje });
    }
    for (const [columna, mensaje] of Object.entries(erroresColumnas)) {
      setError(columna as CampoColumna, { message: mensaje });
    }
    return Object.keys(erroresDatos).length + Object.keys(erroresColumnas).length;
  }

  /** Guarda lo que aun no se guardo (el ultimo campo puede no haber perdido el foco). */
  async function guardarPendientes(): Promise<'guardado' | 'en-cola'> {
    const valores = getValues();
    const cambios: EditarSolicitud = {};
    const pendientes: Record<string, unknown> = {};
    const rutas: Path<ValoresFormulario>[] = [];
    for (const campo of campos) {
      const ruta = `datos.${campo.clave}` as Path<ValoresFormulario>;
      if (esArchivo(campo) || !sinGuardar(ruta)) continue;
      pendientes[campo.clave] = valorDeDatos(campo, valores.datos[campo.clave]);
      rutas.push(ruta);
    }
    if (Object.keys(pendientes).length > 0) cambios.datos = pendientes;
    for (const columna of COLUMNAS) {
      if (!sinGuardar(columna)) continue;
      Object.assign(cambios, { [columna]: valorDeColumna(columna, valores[columna]) });
      rutas.push(columna);
    }
    if (autoguardado.hayCola()) await autoguardado.vaciarCola();
    if (Object.keys(cambios).length === 0) return autoguardado.hayCola() ? 'en-cola' : 'guardado';
    const resultado = await autoguardado.guardar(cambios);
    if (resultado === 'guardado') {
      for (const ruta of rutas) resetField(ruta, { defaultValue: getValues(ruta) });
    }
    return resultado;
  }

  const irA = (nuevo: number) => {
    setResumen(null);
    setIndice(nuevo);
    arriba.current?.scrollIntoView({ block: 'start' });
  };

  function marcarErrores(error: unknown) {
    for (const [clave, mensaje] of Object.entries(erroresPorCampo(error))) {
      const ruta = (COLUMNAS as string[]).includes(clave) ? clave : `datos.${clave}`;
      setError(ruta as Path<ValoresFormulario>, { message: mensaje });
    }
  }

  async function siguiente() {
    setResumen(null);
    const faltan = validarPaso(paso);
    if (faltan > 0) {
      setResumen(
        faltan === 1
          ? 'Te falta completar un campo. Lo marcamos en rojo.'
          : `Te faltan ${faltan} campos. Los marcamos en rojo.`,
      );
      window.setTimeout(() => {
        document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      });
      return;
    }
    try {
      await guardarPendientes();
      irA(indice + 1);
    } catch (error) {
      marcarErrores(error);
      setErrorEnvio(error);
    }
  }

  async function alEnviar() {
    setResumen(null);
    setErrorEnvio(null);
    const faltan = validarPaso('todo');
    if (faltan > 0) {
      // Vuelve al primer paso con algo por completar.
      const primero = pasos.find(
        (p) =>
          (p === 'datos' &&
            (Object.keys(validarColumnas(detalle, getValues())).length > 0 ||
              campos.some((c) => !esArchivo(c) && getValues(`datos.${c.clave}`) === ''))) ||
          (p === 'documentos' &&
            campos.some((c) => esArchivo(c) && c.obligatorio && !detalle.datos[c.clave])),
      );
      if (primero) irA(pasos.indexOf(primero));
      setResumen(
        faltan === 1
          ? 'Te falta completar un campo. Lo marcamos en rojo.'
          : `Te faltan ${faltan} campos. Los marcamos en rojo.`,
      );
      return;
    }
    try {
      if ((await guardarPendientes()) === 'en-cola') {
        setResumen('Sin conexión: cuando vuelva, guardamos tus cambios y podrás enviarla.');
        return;
      }
      await enviar.mutateAsync();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      onListo?.();
    } catch (error) {
      marcarErrores(error);
      setErrorEnvio(error);
    }
  }

  const pideEvento = detalle.tipo.requiereEvento || tiposEvento.length > 0;
  const errorDe = (ruta: string): string | undefined => {
    const [, clave] = ruta.split('.');
    if (clave !== undefined) return errores.datos?.[clave]?.message;
    return errores[ruta as CampoColumna]?.message;
  };
  const ultimo = paso === 'revision';
  const subiendo = Object.keys(progreso).length > 0;

  const pasoDatos = (
    <div className="flex flex-col gap-6">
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
              ayuda="Busca entre todos los eventos que siguen en pie."
              error={errorDe('eventoId')}
              guardado={guardados.has('eventoId')}
              observado={marcados.has('eventoId')}
            >
              {({ id, describedBy, invalido }) => (
                <BuscarEvento
                  id={id}
                  tiposEvento={tiposEvento}
                  valor={eventoElegido}
                  invalido={invalido}
                  describedBy={describedBy}
                  permiteNinguno={!detalle.tipo.requiereEvento}
                  onElegir={elegirEvento}
                />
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
              observado={marcados.has('docenteResponsableId')}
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
                observado={marcados.has('fechaSalida')}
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
                observado={marcados.has('fechaRetorno')}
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
              observado={marcados.has('montoSolicitado')}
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

      {campos.some((c) => !esArchivo(c)) && (
        <fieldset className="flex min-w-0 flex-col gap-4">
          <legend className="mb-3 font-titulo text-[18px] font-semibold">Lo que te piden</legend>
          {campos
            .filter((c) => !esArchivo(c))
            .map((campo) => {
              const ruta = `datos.${campo.clave}` as Path<ValoresFormulario>;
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
                  observado={marcados.has(campo.clave)}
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
      )}
    </div>
  );

  const pasoDocumentos = (
    <fieldset className="flex min-w-0 flex-col gap-5">
      <legend className="mb-3 font-titulo text-[18px] font-semibold">Documentos</legend>
      {campos.filter(esArchivo).map((campo) => (
        <CampoDocumento
          key={campo.clave}
          detalle={detalle}
          campo={campo}
          local={locales[campo.clave]}
          progreso={progreso[campo.clave] ?? null}
          error={erroresArchivo[campo.clave]}
          guardado={guardados.has(`datos.${campo.clave}`)}
          observado={marcados.has(campo.clave)}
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
      ))}
    </fieldset>
  );

  const pasoRevision = (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-[20px]">Revisa antes de enviar</h2>
        <p className="text-[14px] text-texto-2">
          Esto es lo que llegará a quienes firman. Si algo no está bien, edítalo.
        </p>
      </div>
      <Bloque
        titulo="Datos y documentos"
        onEditar={() => {
          irA(0);
        }}
      >
        <Respuestas detalle={detalle} />
      </Bloque>
      {detalle.tipo.esGrupal && (
        <Bloque
          titulo="Quiénes van"
          onEditar={() => {
            irA(pasos.indexOf('participantes'));
          }}
        >
          <Participantes detalle={detalle} editable={false} />
        </Bloque>
      )}
      {muestraClasesAfectadas(detalle.tipo, detalle) && (
        <Bloque titulo="Clases que se van a perder">
          <ClasesAfectadas solicitudId={detalle.id} />
        </Bloque>
      )}
      {detalle.evento && (
        <p className="text-[13px] text-texto-2">
          Evento del {fechaCorta(detalle.evento.fechaInicio)} al{' '}
          {fechaCorta(detalle.evento.fechaFin)}.
        </p>
      )}
    </div>
  );

  return (
    <form
      noValidate
      onSubmit={(e) => {
        // Los botones van en una barra que en el movil esta fuera del form (portal): actuan
        // con su onClick, no con submit.
        e.preventDefault();
      }}
      className="flex flex-col gap-6"
    >
      <div ref={arriba} className="flex scroll-mt-28 flex-col gap-3">
        <Pasos pasos={pasos.map((p) => NOMBRE_PASO[p])} actual={indice} />
      </div>

      {paso === 'datos' && pasoDatos}
      {paso === 'participantes' && (
        <fieldset className="flex min-w-0 flex-col gap-3">
          <legend className="mb-3 flex items-center gap-3 font-titulo text-[18px] font-semibold">
            Quiénes van
            {marcados.has('participantes') && <MarcaPorCorregir />}
          </legend>
          <Participantes detalle={detalle} editable />
        </fieldset>
      )}
      {paso === 'documentos' && pasoDocumentos}
      {paso === 'revision' && pasoRevision}

      {(resumen || errorEnvio !== null) && (
        <div className="flex flex-col gap-2">
          {resumen && (
            <p role="alert" className="flex items-start gap-2 text-[14px] text-rechazado">
              <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
              {resumen}
            </p>
          )}
          <ErrorEnLinea error={errorEnvio} />
        </div>
      )}

      <BarraAccion
        detalle={<EstadoGuardado fase={autoguardado.fase} guardadoEn={autoguardado.guardadoEn} />}
      >
        {indice > 0 && (
          <Boton
            variante="secundario"
            icono={ArrowLeft}
            aria-label="Paso anterior"
            onClick={() => {
              irA(indice - 1);
            }}
          >
            <span className="hidden sm:inline">Atrás</span>
          </Boton>
        )}
        {ultimo ? (
          <Boton
            variante="principal"
            icono={reenviar ? RotateCcw : Send}
            disabled={enviar.isPending || subiendo}
            onClick={() => void alEnviar()}
          >
            {enviar.isPending ? 'Enviando…' : reenviar ? 'Reenviar' : 'Enviar'}
          </Boton>
        ) : (
          <Boton
            variante="principal"
            iconoFinal={ArrowRight}
            disabled={subiendo}
            onClick={() => void siguiente()}
          >
            Siguiente
          </Boton>
        )}
      </BarraAccion>
    </form>
  );
}
