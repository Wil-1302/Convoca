import { ROLES_PERIODOS, periodoSchema, type PeriodoAcademico } from '@convoca/compartido';
import { CalendarRange, PenLine, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useBorrarPeriodo, useGuardarPeriodo, usePeriodos } from '../api/consultas';
import { useSesion } from '../session/useSesion';
import { Boton } from '../ui/Boton';
import { Campo, EntradaFecha, EntradaTexto } from '../ui/Campos';
import { Dialogo } from '../ui/Dialogo';
import { Encabezado } from '../ui/Encabezado';
import { Cargando, EsqueletoFila } from '../ui/Esqueleto';
import { ErrorEnLinea, MensajeError } from '../ui/MensajeError';
import { Vacio } from '../ui/Vacio';
import { erroresPorCampo } from '../utils/errores';
import { fechaCorta, hoyEnLima } from '../utils/formato';

type Ventana = { tipo: 'nuevo' } | { tipo: 'editar' | 'borrar'; periodo: PeriodoAcademico } | null;

function FormularioPeriodo({
  periodo,
  onListo,
}: {
  periodo?: PeriodoAcademico;
  onListo: () => void;
}) {
  const guardar = useGuardarPeriodo();
  const [valores, setValores] = useState({
    nombre: periodo?.nombre ?? '',
    inicio: periodo?.inicio ?? '',
    fin: periodo?.fin ?? '',
  });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const delServidor = erroresPorCampo(guardar.error);
  const cambiar = (campo: keyof typeof valores, valor: string) => {
    setValores((v) => ({ ...v, [campo]: valor }));
    setErrores(({ [campo]: _, ...resto }) => resto);
  };
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const resultado = periodoSchema.safeParse(valores);
        if (!resultado.success) {
          const nuevos: Record<string, string> = {};
          for (const p of resultado.error.issues) nuevos[String(p.path[0])] ??= p.message;
          setErrores(nuevos);
          return;
        }
        guardar.mutate(
          { ...(periodo ? { id: periodo.id } : {}), periodo: valores },
          { onSuccess: onListo },
        );
      }}
    >
      <Campo
        etiqueta="Nombre"
        obligatorio
        ayuda="Como se dice en la escuela: 2026-I, 2026-II."
        error={errores.nombre ?? delServidor.nombre}
      >
        {({ id, describedBy, invalido }) => (
          <EntradaTexto
            id={id}
            value={valores.nombre}
            autoComplete="off"
            aria-describedby={describedBy}
            invalido={invalido}
            className="font-cifra"
            onChange={(e) => {
              cambiar('nombre', e.target.value);
            }}
          />
        )}
      </Campo>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Campo etiqueta="Primer día" obligatorio error={errores.inicio ?? delServidor.inicio}>
          {({ id, describedBy, invalido }) => (
            <EntradaFecha
              id={id}
              value={valores.inicio}
              aria-describedby={describedBy}
              invalido={invalido}
              onChange={(e) => {
                cambiar('inicio', e.target.value);
              }}
            />
          )}
        </Campo>
        <Campo etiqueta="Último día" obligatorio error={errores.fin ?? delServidor.fin}>
          {({ id, describedBy, invalido }) => (
            <EntradaFecha
              id={id}
              value={valores.fin}
              aria-describedby={describedBy}
              invalido={invalido}
              onChange={(e) => {
                cambiar('fin', e.target.value);
              }}
            />
          )}
        </Campo>
      </div>
      <ErrorEnLinea error={Object.keys(delServidor).length > 0 ? null : guardar.error} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Boton variante="fantasma" onClick={onListo}>
          Volver
        </Boton>
        <Boton type="submit" variante="principal" disabled={guardar.isPending}>
          {guardar.isPending ? 'Guardando…' : periodo ? 'Guardar cambios' : 'Agregar periodo'}
        </Boton>
      </div>
    </form>
  );
}

function ConfirmarBorrado({
  periodo,
  onListo,
}: {
  periodo: PeriodoAcademico;
  onListo: () => void;
}) {
  const borrar = useBorrarPeriodo();
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[15px]">
        Los tableros dejarán de contar por <span className="font-cifra">{periodo.nombre}</span>. Las
        solicitudes y firmas no cambian.
      </p>
      <ErrorEnLinea error={borrar.error} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Boton variante="fantasma" onClick={onListo}>
          Volver
        </Boton>
        <Boton
          variante="rechazar"
          icono={Trash2}
          disabled={borrar.isPending}
          onClick={() => {
            borrar.mutate(periodo.id, { onSuccess: onListo });
          }}
        >
          Borrar periodo
        </Boton>
      </div>
    </div>
  );
}

/**
 * Los periodos academicos como datos: dirección o administracion cargan su nombre y sus
 * fechas, y los tableros cuentan por ellos. No se pueden solapar (la API lo impide).
 */
export function Periodos() {
  const { tieneRol } = useSesion();
  const puedeVer = tieneRol(...ROLES_PERIODOS);
  const lista = usePeriodos(puedeVer);
  const [ventana, setVentana] = useState<Ventana>(null);
  const hoy = hoyEnLima();

  if (!puedeVer) {
    return (
      <Vacio ilustracion="calendario" titulo="Esta pantalla es de dirección y administración">
        Los periodos académicos los cargan la dirección y la administración de la escuela.
      </Vacio>
    );
  }
  const cerrar = () => {
    setVentana(null);
  };
  const nuevo = (
    <Boton
      variante="principal"
      icono={Plus}
      onClick={() => {
        setVentana({ tipo: 'nuevo' });
      }}
    >
      Nuevo periodo
    </Boton>
  );

  return (
    <>
      <Encabezado
        titulo="Periodos académicos"
        bajada="Los tableros cuentan por el periodo en que cae cada día. Si hoy no cae en ninguno, lo dicen."
        accion={nuevo}
      />
      {lista.isPending ? (
        <Cargando etiqueta="Cargando los periodos">
          <div className="flex flex-col gap-3">
            {[0, 1].map((i) => (
              <EsqueletoFila key={i} />
            ))}
          </div>
        </Cargando>
      ) : lista.isError ? (
        <MensajeError
          error={lista.error}
          titulo="No pudimos cargar los periodos"
          onReintentar={() => void lista.refetch()}
        />
      ) : lista.data.length === 0 ? (
        <Vacio ilustracion="calendario" titulo="Todavía no hay periodos" accion={nuevo}>
          Carga el semestre en curso para que los tableros cuenten por él.
        </Vacio>
      ) : (
        <ul className="flex flex-col gap-2">
          {lista.data.map((p) => {
            const vigente = p.inicio <= hoy && hoy <= p.fin;
            return (
              <li
                key={p.id}
                className="flex flex-wrap items-center gap-3 rounded-tarjeta border border-borde bg-superficie px-4 py-3"
              >
                <CalendarRange aria-hidden className="size-5 shrink-0 text-texto-3" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="flex items-center gap-2">
                    <span className="font-cifra text-[17px] font-semibold">{p.nombre}</span>
                    {vigente && (
                      <span className="rounded-chip border border-aprobado/40 bg-aprobado/10 px-1.5 py-0.5 text-[12px] font-medium text-aprobado">
                        En curso
                      </span>
                    )}
                  </p>
                  <p className="font-cifra text-[13px] text-texto-2 tabular-nums">
                    <span className="whitespace-nowrap">{fechaCorta(p.inicio)}</span> →{' '}
                    <span className="whitespace-nowrap">{fechaCorta(p.fin)}</span>
                  </p>
                </div>
                <div className="flex gap-1">
                  <Boton
                    variante="fantasma"
                    icono={PenLine}
                    aria-label={`Editar ${p.nombre}`}
                    onClick={() => {
                      setVentana({ tipo: 'editar', periodo: p });
                    }}
                  />
                  <Boton
                    variante="fantasma"
                    icono={Trash2}
                    aria-label={`Borrar ${p.nombre}`}
                    onClick={() => {
                      setVentana({ tipo: 'borrar', periodo: p });
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialogo
        abierto={ventana !== null}
        titulo={
          ventana?.tipo === 'nuevo'
            ? 'Nuevo periodo'
            : ventana?.tipo === 'editar'
              ? `Editar ${ventana.periodo.nombre}`
              : ventana?.tipo === 'borrar'
                ? `¿Borrar ${ventana.periodo.nombre}?`
                : ''
        }
        onCerrar={cerrar}
      >
        {ventana?.tipo === 'nuevo' && <FormularioPeriodo onListo={cerrar} />}
        {ventana?.tipo === 'editar' && (
          <FormularioPeriodo key={ventana.periodo.id} periodo={ventana.periodo} onListo={cerrar} />
        )}
        {ventana?.tipo === 'borrar' && (
          <ConfirmarBorrado periodo={ventana.periodo} onListo={cerrar} />
        )}
      </Dialogo>
    </>
  );
}
