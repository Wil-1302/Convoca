import { zodResolver } from '@hookform/resolvers/zod';
import {
  CLASES_FILA,
  TIPOS_PADRON,
  correoInstitucional,
  estudiantePadronSchema,
  type TipoPadron,
  type ClaseFila,
  type DatosEstudiantePadron,
  type EstudiantePadron,
  type FilaPadron,
  type FilaRevisada,
} from '@convoca/compartido';
import { Check, Pencil, RotateCcw, Save, Undo2, X } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import { Boton } from '../../ui/Boton';
import { Campo, EntradaTexto } from '../../ui/Campos';
import { ChipClaseFila, ChipPadron } from '../../ui/ChipsCuenta';
import { clasesControl } from '../../ui/clases';
import { cx } from '../../ui/cx';
import { ErrorEnLinea } from '../../ui/MensajeError';
import { Vacio } from '../../ui/Vacio';

const nombreCompleto = (e: Pick<FilaPadron, 'apellidoPaterno' | 'apellidoMaterno' | 'nombres'>) =>
  `${[e.apellidoPaterno, e.apellidoMaterno].filter(Boolean).join(' ')}, ${e.nombres}`;

// ---------------------------------------------------------------------------
// Estudiantes o docentes
// ---------------------------------------------------------------------------

/**
 * Botones para elegir entre estudiantes y docentes (y «Todos» si `conTodos`): filtran la lista
 * o dicen de quienes es lo que se importa o se agrega. Con `cuenta`, la cifra de cada uno.
 */
export function ElegirTipo({
  valor,
  onElegir,
  etiqueta,
  conTodos = false,
  cuenta,
  desactivado = false,
}: {
  valor: TipoPadron | undefined;
  onElegir: (tipo: TipoPadron | undefined) => void;
  etiqueta: string;
  conTodos?: boolean;
  cuenta?: Record<TipoPadron, number>;
  desactivado?: boolean;
}) {
  const opciones: { valor: TipoPadron | undefined; texto: string; cifra?: number }[] = [
    ...(conTodos
      ? [
          {
            valor: undefined,
            texto: 'Todos',
            ...(cuenta ? { cifra: cuenta.ESTUDIANTE + cuenta.DOCENTE } : {}),
          },
        ]
      : []),
    ...(['ESTUDIANTE', 'DOCENTE'] as const).map((t) => ({
      valor: t,
      texto: TIPOS_PADRON[t].plural,
      ...(cuenta ? { cifra: cuenta[t] } : {}),
    })),
  ];
  return (
    <div role="radiogroup" aria-label={etiqueta} className="flex flex-wrap gap-1.5">
      {opciones.map((o) => (
        <button
          key={o.texto}
          type="button"
          role="radio"
          aria-checked={valor === o.valor}
          disabled={desactivado}
          onClick={() => {
            onElegir(o.valor);
          }}
          className={cx(
            'se-presiona inline-flex min-h-11 items-center gap-2 rounded-control border px-3 text-[14px] disabled:cursor-not-allowed disabled:opacity-60',
            valor === o.valor
              ? 'border-acento bg-acento/12 text-texto'
              : 'border-borde-fuerte text-texto-2 hover:bg-texto/6',
          )}
        >
          {o.texto}
          {o.cifra !== undefined && <span className="font-cifra tabular-nums">{o.cifra}</span>}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Una fila de la lista
// ---------------------------------------------------------------------------

/**
 * Una persona del padron (estudiante o docente). Quien puede editar ve la casilla para elegirlo (quitar varios a
 * la vez) y sus acciones; quien solo mira (DIRECTOR), solo los datos.
 */
export function FilaEstudiante({
  estudiante,
  elegido = false,
  onElegir,
  onEditar,
  onQuitar,
  onReincorporar,
}: {
  estudiante: EstudiantePadron;
  elegido?: boolean;
  onElegir?: (elegido: boolean) => void;
  onEditar?: () => void;
  onQuitar?: () => void;
  onReincorporar?: () => void;
}) {
  const nombre = nombreCompleto(estudiante);
  const retirado = estudiante.estado === 'RETIRADO';
  return (
    <li
      className={cx(
        'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-tarjeta border bg-superficie p-3',
        elegido ? 'border-acento/60' : 'border-borde',
      )}
    >
      {onElegir && (
        <input
          type="checkbox"
          checked={elegido}
          onChange={(e) => {
            onElegir(e.target.checked);
          }}
          aria-label={`Elegir a ${nombre}`}
          className="size-5 shrink-0 accent-acento"
        />
      )}
      <div className="flex min-w-0 flex-1 basis-56 flex-col">
        <p className={cx('font-medium', retirado && 'text-texto-2')}>{nombre}</p>
        <p className="truncate font-cifra text-[13px] text-texto-2">{estudiante.correo}</p>
      </div>
      {estudiante.anioIngreso === null ? (
        <span className="text-[13px] text-texto-2">{TIPOS_PADRON[estudiante.tipo].singular}</span>
      ) : (
        <span className="font-cifra text-[13px] text-texto-2" title="Año de ingreso">
          {estudiante.anioIngreso}
        </span>
      )}
      <ChipPadron estado={estudiante.estado} />
      {(onEditar ?? onQuitar ?? onReincorporar) && (
        <div className="flex gap-1">
          {onEditar && (
            <Boton
              variante="fantasma"
              icono={Pencil}
              aria-label={`Editar a ${nombre}`}
              onClick={onEditar}
            />
          )}
          {retirado && onReincorporar && (
            <Boton variante="fantasma" icono={RotateCcw} onClick={onReincorporar}>
              Reincorporar
            </Boton>
          )}
          {!retirado && onQuitar && (
            <Boton
              variante="fantasma"
              icono={X}
              aria-label={`Quitar a ${nombre}`}
              onClick={onQuitar}
            />
          )}
        </div>
      )}
    </li>
  );
}

// ---------------------------------------------------------------------------
// Agregar o editar a mano
// ---------------------------------------------------------------------------

type Entrada = z.input<typeof estudiantePadronSchema>;

/**
 * Datos de una persona del padron. El correo puede quedar vacio: se genera con la regla de la
 * UNDAC (se muestra cual saldria). Sirve sobre todo para corregir correos. Al agregar se elige
 * si es estudiante o docente; al editar el tipo no cambia (un docente no tiene año de ingreso).
 */
export function FormularioEstudiante({
  inicial,
  onGuardar,
  onCancelar,
}: {
  inicial?: DatosEstudiantePadron;
  onGuardar: (datos: DatosEstudiantePadron) => Promise<void>;
  onCancelar: () => void;
}) {
  const [error, setError] = useState<unknown>(null);
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Entrada, unknown, DatosEstudiantePadron>({
    resolver: zodResolver(estudiantePadronSchema),
    defaultValues: inicial ?? {
      tipo: 'ESTUDIANTE',
      apellidoPaterno: '',
      apellidoMaterno: '',
      nombres: '',
      correo: '',
      anioIngreso: new Date().getFullYear(),
    },
  });
  const [paterno, materno, nombres, tipo] = useWatch({
    control,
    name: ['apellidoPaterno', 'apellidoMaterno', 'nombres', 'tipo'],
  });
  const docente = tipo === 'DOCENTE';
  const generado =
    paterno.trim() && nombres.trim()
      ? correoInstitucional({
          nombres,
          apellidoPaterno: paterno,
          apellidoMaterno: materno ?? null,
        })
      : null;

  const enviar = handleSubmit(async (datos) => {
    setError(null);
    try {
      await onGuardar(datos);
    } catch (e) {
      setError(e);
    }
  });

  return (
    <form onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4" noValidate>
      {!inicial && (
        <ElegirTipo
          etiqueta="Es"
          valor={tipo ?? 'ESTUDIANTE'}
          onElegir={(t) => {
            setValue('tipo', t ?? 'ESTUDIANTE');
            if (t === 'DOCENTE') setValue('anioIngreso', null);
            else setValue('anioIngreso', new Date().getFullYear());
          }}
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Apellido paterno" obligatorio error={errors.apellidoPaterno?.message}>
          {({ id, describedBy, invalido }) => (
            <EntradaTexto
              id={id}
              aria-describedby={describedBy}
              invalido={invalido}
              {...register('apellidoPaterno')}
            />
          )}
        </Campo>
        <Campo etiqueta="Apellido materno" error={errors.apellidoMaterno?.message}>
          {({ id, describedBy, invalido }) => (
            <EntradaTexto
              id={id}
              aria-describedby={describedBy}
              invalido={invalido}
              {...register('apellidoMaterno')}
            />
          )}
        </Campo>
      </div>
      <Campo etiqueta="Nombres" obligatorio error={errors.nombres?.message}>
        {({ id, describedBy, invalido }) => (
          <EntradaTexto
            id={id}
            aria-describedby={describedBy}
            invalido={invalido}
            {...register('nombres')}
          />
        )}
      </Campo>
      <div className={cx('grid gap-4', !docente && 'sm:grid-cols-[1fr_9rem]')}>
        <Campo
          etiqueta="Correo institucional"
          ayuda={
            generado
              ? `Si lo dejas vacío: ${generado}`
              : 'Si lo dejas vacío, se genera con la regla.'
          }
          error={errors.correo?.message}
        >
          {({ id, describedBy, invalido }) => (
            <EntradaTexto
              id={id}
              type="email"
              inputMode="email"
              placeholder={generado ?? 'nombre@undac.edu.pe'}
              aria-describedby={describedBy}
              invalido={invalido}
              className="font-cifra"
              {...register('correo')}
            />
          )}
        </Campo>
        {!docente && (
          <Campo
            etiqueta="Año de ingreso"
            obligatorio
            error={errors.anioIngreso && 'Un año de 4 dígitos'}
          >
            {({ id, describedBy, invalido }) => (
              <EntradaTexto
                id={id}
                inputMode="numeric"
                aria-describedby={describedBy}
                invalido={invalido}
                className="font-cifra"
                {...register('anioIngreso', { valueAsNumber: true })}
              />
            )}
          </Campo>
        )}
      </div>
      <ErrorEnLinea error={error} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Boton variante="fantasma" onClick={onCancelar}>
          Cancelar
        </Boton>
        <Boton type="submit" variante="principal" icono={Save} disabled={isSubmitting}>
          {isSubmitting ? 'Guardando…' : 'Guardar'}
        </Boton>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Vista previa de una importacion
// ---------------------------------------------------------------------------

type Filtro = 'TODAS' | 'NUEVAS' | 'REVISAR' | 'EXISTENTES';

const POR_REVISAR: ClaseFila[] = ['CORREO_REPETIDO', 'OTRO_DOMINIO', 'INCOMPLETA'];

const FILTROS: Record<Filtro, { texto: string; incluye: (c: ClaseFila) => boolean }> = {
  REVISAR: { texto: 'Por revisar', incluye: (c) => POR_REVISAR.includes(c) },
  NUEVAS: { texto: 'Nuevas', incluye: (c) => c === 'NUEVA' },
  EXISTENTES: { texto: 'Ya en el padrón', incluye: (c) => c === 'EXISTENTE' },
  TODAS: { texto: 'Todas', incluye: () => true },
};

/** Corregir una fila ahi mismo: sus datos y el correo. Al guardar se vuelve a clasificar. */
function CorregirFila({
  fila,
  onGuardar,
  onCancelar,
}: {
  fila: FilaRevisada;
  onGuardar: (fila: FilaPadron) => void;
  onCancelar: () => void;
}) {
  const [datos, setDatos] = useState({
    apellidoPaterno: fila.apellidoPaterno,
    apellidoMaterno: fila.apellidoMaterno ?? '',
    nombres: fila.nombres,
    correo: fila.correo ?? '',
    anioIngreso: fila.anioIngreso === null ? '' : String(fila.anioIngreso),
  });
  const campo = (clave: keyof typeof datos, etiqueta: string, cifra = false) => (
    <label className="flex flex-col gap-1 text-[13px] text-texto-2">
      {etiqueta}
      <input
        value={datos[clave]}
        onChange={(e) => {
          setDatos({ ...datos, [clave]: e.target.value });
        }}
        className={cx(clasesControl(false), cifra && 'font-cifra')}
      />
    </label>
  );
  return (
    <div className="mt-2 grid w-full gap-3 border-t border-borde pt-3 sm:grid-cols-2">
      {campo('correo', 'Correo institucional', true)}
      {fila.tipo === 'ESTUDIANTE' && campo('anioIngreso', 'Año de ingreso', true)}
      {campo('apellidoPaterno', 'Apellido paterno')}
      {campo('apellidoMaterno', 'Apellido materno')}
      <div className="sm:col-span-2">{campo('nombres', 'Nombres')}</div>
      <div className="flex gap-2 sm:col-span-2 sm:justify-end">
        <Boton variante="fantasma" onClick={onCancelar}>
          Cancelar
        </Boton>
        <Boton
          icono={Check}
          onClick={() => {
            const anio = Number(datos.anioIngreso);
            onGuardar({
              origen: fila.origen,
              apellidoPaterno: datos.apellidoPaterno,
              apellidoMaterno: datos.apellidoMaterno.trim() || null,
              nombres: datos.nombres,
              correo: datos.correo.trim().toLowerCase() || null,
              anioIngreso:
                fila.tipo === 'ESTUDIANTE' && /^\d{4}$/.test(datos.anioIngreso) ? anio : null,
              tipo: fila.tipo,
            });
          }}
        >
          Aplicar
        </Boton>
      </div>
    </div>
  );
}

/**
 * Cada fila leida de los archivos, con su clase y el motivo. Las nuevas se importan salvo las
 * que el admin descarte; las demas no entran hasta corregirlas (o se dejan fuera). Los
 * apellidos compuestos y los correos generados van marcados para revisarlos.
 */
export function VistaPrevia({
  filas,
  cuenta,
  descartadas,
  onDescartar,
  onCorregir,
}: {
  filas: FilaRevisada[];
  cuenta: Record<ClaseFila, number>;
  descartadas: ReadonlySet<number>;
  onDescartar: (indice: number, descartar: boolean) => void;
  onCorregir: (indice: number, fila: FilaPadron) => void;
}) {
  const porRevisar = POR_REVISAR.reduce((n, c) => n + cuenta[c], 0);
  const [filtro, setFiltro] = useState<Filtro>(porRevisar > 0 ? 'REVISAR' : 'TODAS');
  const [corrigiendo, setCorrigiendo] = useState<number | null>(null);
  const visibles = filas
    .map((fila, indice) => ({ fila, indice }))
    .filter(({ fila }) => FILTROS[filtro].incluye(fila.clase));
  const cuantas: Record<Filtro, number> = {
    REVISAR: porRevisar,
    NUEVAS: cuenta.NUEVA,
    EXISTENTES: cuenta.EXISTENTE,
    TODAS: filas.length,
  };

  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Qué filas mostrar" className="flex flex-wrap gap-1.5">
        {(Object.keys(FILTROS) as Filtro[]).map((f) => (
          <button
            key={f}
            type="button"
            role="radio"
            aria-checked={filtro === f}
            onClick={() => {
              setFiltro(f);
            }}
            className={cx(
              'se-presiona inline-flex min-h-11 items-center gap-2 rounded-control border px-3 text-[14px]',
              filtro === f
                ? 'border-acento bg-acento/12 text-texto'
                : 'border-borde-fuerte text-texto-2 hover:bg-texto/6',
            )}
          >
            {FILTROS[f].texto}
            <span className="font-cifra tabular-nums">{cuantas[f]}</span>
          </button>
        ))}
      </div>
      {visibles.length === 0 ? (
        <Vacio ilustracion="busqueda" titulo="No hay filas en este grupo" className="py-6">
          Elige otro grupo arriba para ver sus filas.
        </Vacio>
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Filas leídas">
          {visibles.map(({ fila, indice }) => {
            const descartada = descartadas.has(indice);
            return (
              <li
                key={`${fila.origen}-${indice}`}
                className={cx(
                  'flex flex-wrap items-start gap-x-3 gap-y-2 rounded-tarjeta border border-borde bg-superficie p-3',
                  descartada && 'opacity-60',
                )}
              >
                <ChipClaseFila clase={fila.clase} />
                <div className="flex min-w-0 flex-1 basis-60 flex-col gap-0.5">
                  <p className={cx('font-medium', descartada && 'line-through')}>
                    {nombreCompleto(fila)}
                  </p>
                  <p className="font-cifra text-[13px] break-all text-texto-2">
                    {fila.correo ?? 'sin correo'}
                    {fila.anioIngreso !== null && ` · ${fila.anioIngreso}`}
                  </p>
                  <p className="flex flex-wrap gap-x-3 text-[12px] text-texto-2">
                    <span className="font-cifra">{fila.origen}</span>
                    {fila.correoGenerado && <span>correo generado con la regla</span>}
                    {fila.apellidoCompuesto && (
                      <span className="text-observado">apellido compuesto: revisa el correo</span>
                    )}
                  </p>
                  {fila.motivo && <p className="text-[13px] text-observado">{fila.motivo}</p>}
                </div>
                <div className="flex gap-1">
                  {fila.clase !== 'EXISTENTE' && (
                    <Boton
                      variante="fantasma"
                      icono={Pencil}
                      onClick={() => {
                        setCorrigiendo(corrigiendo === indice ? null : indice);
                      }}
                    >
                      Corregir
                    </Boton>
                  )}
                  {fila.clase === 'NUEVA' && (
                    <Boton
                      variante="fantasma"
                      icono={descartada ? Undo2 : X}
                      onClick={() => {
                        onDescartar(indice, !descartada);
                      }}
                    >
                      {descartada ? 'Incluir' : 'Descartar'}
                    </Boton>
                  )}
                </div>
                {corrigiendo === indice && (
                  <CorregirFila
                    fila={fila}
                    onCancelar={() => {
                      setCorrigiendo(null);
                    }}
                    onGuardar={(corregida) => {
                      setCorrigiendo(null);
                      onCorregir(indice, corregida);
                    }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-[13px] text-texto-2">
        {CLASES_FILA.NUEVA.texto}: se importa. Lo demás no entra hasta que lo corrijas; puedes
        importar las nuevas ahora y volver a subir el archivo después.
      </p>
    </div>
  );
}
