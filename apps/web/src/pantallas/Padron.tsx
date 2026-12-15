import {
  LIMITES_PADRON,
  TIPOS_PADRON,
  type EstudiantePadron,
  type FilaPadron,
  type TipoPadron,
} from '@convoca/compartido';
import { Download, FileUp, Search, Trash2, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGuardarEstudiante,
  usePadron,
  useQuitarDelPadron,
  useReincorporar,
} from '../api/consultas';
import { padron, type FiltrosPadron, type Revision } from '../api/endpoints';
import { useSesion } from '../session/useSesion';
import { Boton } from '../ui/Boton';
import { EntradaTexto, Selector } from '../ui/Campos';
import { ContadoresAnio } from '../ui/ContadoresAnio';
import { Dialogo } from '../ui/Dialogo';
import { Encabezado } from '../ui/Encabezado';
import { Cargando, EsqueletoFila } from '../ui/Esqueleto';
import { ErrorEnLinea, MensajeError } from '../ui/MensajeError';
import { SoltarArchivos } from '../ui/SoltarArchivos';
import { Vacio } from '../ui/Vacio';
import { mensajeDeError } from '../utils/errores';
import {
  ElegirTipo,
  FilaEstudiante,
  FormularioEstudiante,
  VistaPrevia,
} from './padron/PiezasPadron';

/** Espera a que dejen de escribir antes de buscar. */
function useDemorado<T>(valor: T, ms = 300): T {
  const [demorado, setDemorado] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => {
      setDemorado(valor);
    }, ms);
    return () => {
      clearTimeout(t);
    };
  }, [valor, ms]);
  return demorado;
}

async function descargarPlantilla(): Promise<void> {
  const archivo = await padron.plantilla();
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = 'plantilla-padron.xlsx';
  enlace.click();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// Importar: elegir archivos -> vista previa -> confirmar
// ---------------------------------------------------------------------------

const AYUDA_IMPORTAR: Record<TipoPadron, string> = {
  ESTUDIANTE: 'El PDF del cuadro de mérito de e-UNDAC, o la plantilla en Excel o CSV.',
  DOCENTE: 'La plantilla en Excel o CSV, sin el año de ingreso.',
};

function ImportarPadron({ onListo }: { onListo: (importados: number) => void }) {
  const cliente = useQueryClient();
  const [tipo, setTipo] = useState<TipoPadron>('ESTUDIANTE');
  const [filas, setFilas] = useState<FilaPadron[]>([]);
  const [revision, setRevision] = useState<Revision | null>(null);
  const [descartadas, setDescartadas] = useState<Set<number>>(new Set());
  const [ocupado, setOcupado] = useState(false);
  const [errores, setErrores] = useState<string[]>([]);
  const [error, setError] = useState<unknown>(null);

  const revisar = async (todas: FilaPadron[]) => {
    setFilas(todas);
    setRevision(todas.length > 0 ? await padron.revisar(todas) : null);
  };

  const leer = async (archivos: File[]) => {
    setOcupado(true);
    setErrores([]);
    setError(null);
    const nuevas: FilaPadron[] = [];
    const problemas: string[] = [];
    for (const archivo of archivos) {
      try {
        nuevas.push(...(await padron.leer(archivo, tipo)).filas);
      } catch (e) {
        problemas.push(`${archivo.name}: ${mensajeDeError(e)}`);
      }
    }
    setErrores(problemas);
    try {
      await revisar([...filas, ...nuevas]);
    } catch (e) {
      setError(e);
    } finally {
      setOcupado(false);
    }
  };

  const aImportar = revision
    ? filas.filter((_, i) => revision.filas[i]?.clase === 'NUEVA' && !descartadas.has(i))
    : [];

  const importar = async () => {
    setOcupado(true);
    setError(null);
    try {
      const { importados } = await padron.importar(aImportar);
      await cliente.invalidateQueries({ queryKey: ['padron'] });
      onListo(importados);
    } catch (e) {
      setError(e);
      // Algo cambio en el padron mientras tanto: se vuelve a clasificar.
      await revisar(filas).catch(() => undefined);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <ElegirTipo
        etiqueta="Qué vas a importar"
        valor={tipo}
        desactivado={filas.length > 0}
        onElegir={(t) => {
          setTipo(t ?? 'ESTUDIANTE');
        }}
      />
      <SoltarArchivos
        titulo={filas.length ? 'Agregar más archivos' : 'Elige o suelta los archivos'}
        ayuda={`${AYUDA_IMPORTAR[tipo]} Varios a la vez, hasta ${LIMITES_PADRON.bytes / 1024 / 1024} MB cada uno. Solo se leen: no se guardan.`}
        aceptar={
          tipo === 'DOCENTE'
            ? '.xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            : '.pdf,.xlsx,.csv,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        }
        ocupado={ocupado}
        onElegir={(archivos) => void leer(archivos)}
      />
      <Boton
        variante="fantasma"
        icono={Download}
        className="w-fit"
        onClick={() => {
          descargarPlantilla().catch((e: unknown) => {
            setError(e);
          });
        }}
      >
        Descargar la plantilla en Excel
      </Boton>
      {errores.length > 0 && (
        <ul role="alert" className="flex flex-col gap-1 text-[14px] text-rechazado">
          {errores.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {revision && (
        <VistaPrevia
          filas={revision.filas}
          cuenta={revision.cuenta}
          descartadas={descartadas}
          onDescartar={(i, descartar) => {
            const otras = new Set(descartadas);
            if (descartar) otras.add(i);
            else otras.delete(i);
            setDescartadas(otras);
          }}
          onCorregir={(i, fila) => {
            setOcupado(true);
            revisar(filas.map((f, j) => (j === i ? fila : f)))
              .catch((e: unknown) => {
                setError(e);
              })
              .finally(() => {
                setOcupado(false);
              });
          }}
        />
      )}
      <ErrorEnLinea error={error} />
      {revision && (
        <div className="capa-flotante sticky -bottom-4 -mx-4 flex flex-col gap-2 border-t border-borde p-4 sm:-bottom-6 sm:-mx-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="text-[14px] text-texto-2">
            Entran <span className="font-cifra text-texto">{aImportar.length}</span> de{' '}
            <span className="font-cifra">{filas.length}</span> filas, todas juntas o ninguna.
          </p>
          <Boton
            variante="principal"
            icono={FileUp}
            disabled={ocupado || aImportar.length === 0}
            onClick={() => void importar()}
          >
            {ocupado ? 'Un momento…' : `Importar ${aImportar.length}`}
          </Boton>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// La pantalla
// ---------------------------------------------------------------------------

type Ventana =
  | { tipo: 'importar' }
  | { tipo: 'agregar' }
  | { tipo: 'editar'; estudiante: EstudiantePadron }
  | { tipo: 'quitar'; ids: number[] }
  | null;

/**
 * /admin/padron: los estudiantes y docentes que pueden crear su cuenta. ADMIN lo modifica (importar,
 * agregar, editar, quitar, reincorporar); DIRECTOR solo lo ve.
 */
export function Padron() {
  const { tieneRol } = useSesion();
  const puedeVer = tieneRol('ADMIN', 'DIRECTOR');
  const esAdmin = tieneRol('ADMIN');
  const [texto, setTexto] = useState('');
  const q = useDemorado(texto.trim());
  const [tipo, setTipo] = useState<TipoPadron | undefined>();
  const [anio, setAnio] = useState<number | undefined>();
  const [estado, setEstado] = useState<FiltrosPadron['estado']>();
  const filtros: FiltrosPadron = {
    ...(q ? { q } : {}),
    ...(tipo ? { tipo } : {}),
    ...(anio ? { anio } : {}),
    ...(estado ? { estado } : {}),
  };
  const lista = usePadron(filtros);
  const [elegidos, setElegidos] = useState<Set<number>>(new Set());
  const [ventana, setVentana] = useState<Ventana>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const guardar = useGuardarEstudiante();
  const quitar = useQuitarDelPadron();
  const reincorporar = useReincorporar();

  if (!puedeVer) {
    return (
      <Vacio ilustracion="acceso" titulo="Esta pantalla es de dirección y administración">
        El padrón solo lo ven la dirección y la administración de la escuela.
      </Vacio>
    );
  }

  const cerrar = () => {
    setVentana(null);
    quitar.reset();
  };
  const estudiantes = lista.data?.estudiantes ?? [];

  return (
    <>
      <Encabezado
        antetitulo="Administración"
        titulo="Padrón"
        bajada="Estudiantes y docentes de la escuela: solo quien está aquí puede crear su cuenta, con su correo institucional."
        accion={
          esAdmin && (
            <div className="flex flex-wrap gap-2">
              <Boton
                icono={UserPlus}
                onClick={() => {
                  setVentana({ tipo: 'agregar' });
                }}
              >
                Agregar
              </Boton>
              <Boton
                variante="principal"
                icono={FileUp}
                onClick={() => {
                  setVentana({ tipo: 'importar' });
                }}
              >
                Importar archivos
              </Boton>
            </div>
          )
        }
      />

      {aviso && (
        <p
          role="status"
          className="mb-4 rounded-control border border-aprobado/40 bg-aprobado/10 p-3 text-[14px]"
        >
          {aviso}
        </p>
      )}

      {lista.data && (
        <div className="mb-4">
          <ElegirTipo
            etiqueta="De quiénes"
            conTodos
            valor={tipo}
            cuenta={lista.data.porTipo}
            onElegir={(t) => {
              setTipo(t);
              if (t === 'DOCENTE') setAnio(undefined);
            }}
          />
        </div>
      )}

      {lista.data && tipo !== 'DOCENTE' && lista.data.porAnio.length > 0 && (
        <div className="mb-4">
          <ContadoresAnio porAnio={lista.data.porAnio} elegido={anio} onElegir={setAnio} />
        </div>
      )}

      <div role="search" className="mb-4 grid gap-2 sm:grid-cols-[1fr_12rem]">
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-texto-2"
          />
          <EntradaTexto
            type="search"
            aria-label="Buscar en el padrón"
            placeholder="Apellido, nombre o correo"
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
            }}
            className="pl-9"
          />
        </div>
        <Selector
          aria-label="Estado"
          value={estado ?? ''}
          onChange={(e) => {
            setEstado((e.target.value || undefined) as FiltrosPadron['estado']);
          }}
        >
          <option value="">Todos los estados</option>
          <option value="PENDIENTE">Sin cuenta</option>
          <option value="REGISTRADO">Con cuenta</option>
          <option value="RETIRADO">Retirados</option>
        </Selector>
      </div>

      {esAdmin && elegidos.size > 0 && (
        <div className="capa-flotante sticky top-16 z-10 mb-3 flex items-center justify-between gap-3 rounded-tarjeta border border-borde-fuerte p-2 pl-4 md:top-3">
          <p className="text-[14px]">
            <span className="font-cifra">{elegidos.size}</span> elegido
            {elegidos.size === 1 ? '' : 's'}
          </p>
          <div className="flex gap-1">
            <Boton
              variante="fantasma"
              onClick={() => {
                setElegidos(new Set());
              }}
            >
              Soltar
            </Boton>
            <Boton
              variante="rechazar"
              icono={Trash2}
              onClick={() => {
                setVentana({ tipo: 'quitar', ids: [...elegidos] });
              }}
            >
              Quitar
            </Boton>
          </div>
        </div>
      )}

      {lista.isPending ? (
        <Cargando etiqueta="Cargando el padrón">
          <div className="flex flex-col gap-2">
            {[0, 1, 2, 3].map((i) => (
              <EsqueletoFila key={i} />
            ))}
          </div>
        </Cargando>
      ) : lista.isError ? (
        <MensajeError error={lista.error} onReintentar={() => void lista.refetch()} />
      ) : estudiantes.length === 0 ? (
        Object.keys(filtros).length > 0 ? (
          <Vacio ilustracion="busqueda" titulo="Nadie coincide con esa búsqueda">
            Prueba con otro apellido o quita los filtros.
          </Vacio>
        ) : (
          <Vacio
            ilustracion="padron"
            titulo="El padrón está vacío"
            accion={
              esAdmin && (
                <Boton
                  variante="principal"
                  icono={FileUp}
                  onClick={() => {
                    setVentana({ tipo: 'importar' });
                  }}
                >
                  Importar archivos
                </Boton>
              )
            }
          >
            Importa los cuadros de mérito de e-UNDAC y la plantilla de docentes en Excel o CSV.
          </Vacio>
        )
      ) : (
        <>
          <p className="mb-2 text-[13px] text-texto-2">
            <span className="font-cifra">{lista.data.total}</span>{' '}
            {tipo
              ? (lista.data.total === 1
                  ? TIPOS_PADRON[tipo].singular
                  : TIPOS_PADRON[tipo].plural
                ).toLowerCase()
              : lista.data.total === 1
                ? 'persona'
                : 'personas'}
          </p>
          <ul className="flex flex-col gap-2" aria-label="Personas del padrón">
            {estudiantes.map((e) =>
              esAdmin ? (
                <FilaEstudiante
                  key={e.id}
                  estudiante={e}
                  elegido={elegidos.has(e.id)}
                  onElegir={(si) => {
                    const otros = new Set(elegidos);
                    if (si) otros.add(e.id);
                    else otros.delete(e.id);
                    setElegidos(otros);
                  }}
                  onEditar={() => {
                    setVentana({ tipo: 'editar', estudiante: e });
                  }}
                  onQuitar={() => {
                    setVentana({ tipo: 'quitar', ids: [e.id] });
                  }}
                  onReincorporar={() => {
                    reincorporar.mutate(e.id, {
                      onSuccess: () => {
                        setAviso(`${e.nombres} ${e.apellidoPaterno} volvió al padrón.`);
                      },
                    });
                  }}
                />
              ) : (
                <FilaEstudiante key={e.id} estudiante={e} />
              ),
            )}
          </ul>
        </>
      )}
      <ErrorEnLinea error={reincorporar.error} />

      <Dialogo
        abierto={ventana?.tipo === 'importar'}
        titulo="Importar al padrón"
        bajada="Revisa cada fila antes de confirmar: nada se guarda hasta que pulses Importar."
        ancho="xl"
        onCerrar={cerrar}
      >
        <ImportarPadron
          onListo={(n) => {
            setVentana(null);
            setAviso(
              n === 1
                ? 'Se importó 1 persona al padrón.'
                : `Se importaron ${n} personas al padrón.`,
            );
          }}
        />
      </Dialogo>

      <Dialogo
        abierto={ventana?.tipo === 'agregar' || ventana?.tipo === 'editar'}
        titulo={
          ventana?.tipo === 'editar'
            ? `Editar ${TIPOS_PADRON[ventana.estudiante.tipo].singular.toLowerCase()}`
            : 'Agregar al padrón'
        }
        bajada={
          ventana?.tipo === 'editar'
            ? 'Si ya tiene cuenta, su nombre y su correo de acceso cambian también.'
            : 'Para quien retoma la carrera, llega por traslado o un docente nuevo.'
        }
        onCerrar={cerrar}
      >
        <FormularioEstudiante
          {...(ventana?.tipo === 'editar'
            ? {
                inicial: {
                  tipo: ventana.estudiante.tipo,
                  apellidoPaterno: ventana.estudiante.apellidoPaterno,
                  apellidoMaterno: ventana.estudiante.apellidoMaterno,
                  nombres: ventana.estudiante.nombres,
                  correo: ventana.estudiante.correo,
                  anioIngreso: ventana.estudiante.anioIngreso,
                },
              }
            : {})}
          onCancelar={cerrar}
          onGuardar={async (datos) => {
            const id = ventana?.tipo === 'editar' ? ventana.estudiante.id : undefined;
            const guardado = await guardar.mutateAsync({ ...(id ? { id } : {}), datos });
            setVentana(null);
            setAviso(`${guardado.nombres} ${guardado.apellidoPaterno}: ${guardado.correo}`);
          }}
        />
      </Dialogo>

      <Dialogo
        abierto={ventana?.tipo === 'quitar'}
        titulo={
          ventana?.tipo === 'quitar' && ventana.ids.length > 1
            ? `Quitar a ${ventana.ids.length} personas`
            : 'Quitar del padrón'
        }
        onCerrar={cerrar}
      >
        <p className="text-texto-2">
          Quien todavía no tiene cuenta se borra del padrón. Quien ya la tiene pasa a{' '}
          <strong className="text-texto">retirado</strong>: su cuenta se desactiva y su historial se
          conserva. Puedes reincorporarlo después.
        </p>
        <ErrorEnLinea error={quitar.error} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Boton variante="fantasma" onClick={cerrar}>
            Cancelar
          </Boton>
          <Boton
            variante="rechazar"
            icono={Trash2}
            disabled={quitar.isPending}
            onClick={() => {
              if (ventana?.tipo !== 'quitar') return;
              quitar.mutate(ventana.ids, {
                onSuccess: ({ borrados, retirados }) => {
                  setVentana(null);
                  setElegidos(new Set());
                  setAviso(
                    [
                      borrados && `${borrados} borrado${borrados === 1 ? '' : 's'}`,
                      retirados && `${retirados} retirado${retirados === 1 ? '' : 's'}`,
                    ]
                      .filter(Boolean)
                      .join(' y ') + ' del padrón.',
                  );
                },
              });
            }}
          >
            Quitar
          </Boton>
        </div>
      </Dialogo>
    </>
  );
}
