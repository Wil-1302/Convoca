import {
  decisionSchema,
  type AccionDecision,
  type CampoObservable,
  type DecisionEntrada,
} from '@convoca/compartido';
import { Check, MessageSquareWarning, X, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { erroresPorCampo } from '../utils/errores';
import { enSoles } from '../utils/formato';
import { Boton } from './Boton';
import { AreaTexto, Campo, EntradaTexto } from './Campos';
import type { VarianteBoton } from './clases';
import { Dialogo } from './Dialogo';
import { MarcarCampos } from './MarcarCampos';
import { ErrorEnLinea } from './MensajeError';

const ACCIONES: Record<
  AccionDecision,
  {
    titulo: string;
    bajada: string;
    boton: string;
    variante: VarianteBoton;
    icono: LucideIcon;
    ayuda: string;
  }
> = {
  APROBAR: {
    titulo: '¿Apruebas esta solicitud?',
    bajada: 'Pasa al siguiente paso o, si eres el último, queda aprobada.',
    boton: 'Sí, aprobar',
    variante: 'aprobar',
    icono: Check,
    ayuda: 'Opcional: el estudiante lo leerá.',
  },
  OBSERVAR: {
    titulo: 'Observar: qué debe corregir',
    bajada: 'Vuelve al estudiante con lo que marques; al reenviarla, regresa a tu paso.',
    boton: 'Enviar observación',
    variante: 'observar',
    icono: MessageSquareWarning,
    ayuda: 'Explica qué corregir en cada campo marcado.',
  },
  RECHAZAR: {
    titulo: '¿Rechazas esta solicitud?',
    bajada: 'El trámite termina aquí y no se puede reenviar.',
    boton: 'Sí, rechazar',
    variante: 'rechazar',
    icono: X,
    ayuda: 'Obligatorio: el estudiante leerá por qué.',
  },
};

/** El monto que este paso puede aprobar: no pasa de lo pedido ni de lo que aprobo el anterior. */
export interface MontoDecision {
  solicitado: number;
  tope: number;
}

/**
 * Confirmar una decision. Es la confirmacion de los atajos A, O y R, y ademas pide lo que
 * cada accion necesita: al observar, los campos a corregir (al menos uno) y el comentario;
 * al rechazar, el motivo; al aprobar un tramite con monto, cuanto se aprueba (empieza en el
 * tope). Valida con el mismo esquema que la API.
 */
export function DialogoDecision({
  accion,
  onCerrar,
  onConfirmar,
  campos,
  monto,
  enviando = false,
  error,
}: {
  /** null: cerrado. */
  accion: AccionDecision | null;
  onCerrar: () => void;
  onConfirmar: (decision: DecisionEntrada) => void;
  campos: CampoObservable[];
  monto: MontoDecision | null;
  enviando?: boolean;
  error?: unknown;
}) {
  return (
    <Dialogo
      abierto={accion !== null}
      titulo={accion ? ACCIONES[accion].titulo : ''}
      bajada={accion ? ACCIONES[accion].bajada : undefined}
      ancho={accion === 'OBSERVAR' ? 'xl' : 'md'}
      onCerrar={onCerrar}
    >
      {accion && (
        <Formulario
          key={accion}
          accion={accion}
          campos={campos}
          monto={monto}
          enviando={enviando}
          error={error}
          onCerrar={onCerrar}
          onConfirmar={onConfirmar}
        />
      )}
    </Dialogo>
  );
}

function Formulario({
  accion,
  campos,
  monto,
  enviando,
  error,
  onCerrar,
  onConfirmar,
}: {
  accion: AccionDecision;
  campos: CampoObservable[];
  monto: MontoDecision | null;
  enviando: boolean;
  error: unknown;
  onCerrar: () => void;
  onConfirmar: (decision: DecisionEntrada) => void;
}) {
  const conf = ACCIONES[accion];
  const pideMonto = accion === 'APROBAR' && monto !== null;
  const [comentario, setComentario] = useState('');
  const [marcados, setMarcados] = useState<string[]>([]);
  const [montoTexto, setMontoTexto] = useState(monto ? monto.tope.toFixed(2) : '');
  const [errores, setErrores] = useState<Record<string, string>>({});
  const delServidor = erroresPorCampo(error);

  function confirmar() {
    const nuevos: Record<string, string> = {};
    if (accion === 'OBSERVAR' && marcados.length === 0) {
      nuevos.camposObservados = 'Marca al menos un campo: el estudiante sabrá dónde corregir.';
    }
    const valor = Number(montoTexto.replace(',', '.'));
    if (pideMonto) {
      if (!montoTexto.trim() || !Number.isFinite(valor) || valor <= 0) {
        nuevos.montoAprobado = 'Escribe el monto que apruebas.';
      } else if (valor > monto.tope) {
        nuevos.montoAprobado = `No puede pasar de ${enSoles(monto.tope)}.`;
      }
    }
    const decision: DecisionEntrada = {
      accion,
      comentario,
      ...(accion === 'OBSERVAR' ? { camposObservados: marcados } : {}),
      ...(pideMonto ? { montoAprobado: valor } : {}),
    };
    const resultado = decisionSchema.safeParse(decision);
    if (!resultado.success) {
      for (const problema of resultado.error.issues) {
        const campo = String(problema.path[0] ?? 'comentario');
        nuevos[campo] ??=
          campo === 'comentario'
            ? accion === 'OBSERVAR'
              ? 'Escribe qué debe corregir: el estudiante lo leerá.'
              : 'Escribe por qué la rechazas: el estudiante lo leerá.'
            : problema.message;
      }
    }
    setErrores(nuevos);
    if (Object.keys(nuevos).length === 0) onConfirmar(decision);
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        confirmar();
      }}
    >
      {accion === 'OBSERVAR' && (
        <MarcarCampos
          campos={campos}
          marcados={marcados}
          onCambiar={(nuevos) => {
            setMarcados(nuevos);
            setErrores(({ camposObservados: _, ...resto }) => resto);
          }}
          error={errores.camposObservados ?? delServidor.camposObservados}
        />
      )}
      {pideMonto && (
        <Campo
          etiqueta="Monto que apruebas (S/)"
          htmlFor="monto-aprobado"
          obligatorio
          ayuda={
            monto.tope < monto.solicitado
              ? `Pidió ${enSoles(monto.solicitado)}; el paso anterior aprobó ${enSoles(monto.tope)}. Puedes bajarlo, no subirlo.`
              : `Pidió ${enSoles(monto.solicitado)}. Puedes aprobar eso o menos.`
          }
          error={errores.montoAprobado ?? delServidor.montoAprobado}
        >
          {({ id, describedBy, invalido }) => (
            <EntradaTexto
              id={id}
              inputMode="decimal"
              autoComplete="off"
              value={montoTexto}
              aria-describedby={describedBy}
              invalido={invalido}
              className="font-cifra tabular-nums sm:max-w-48"
              onChange={(e) => {
                setMontoTexto(e.target.value);
                setErrores(({ montoAprobado: _, ...resto }) => resto);
              }}
            />
          )}
        </Campo>
      )}
      <Campo
        etiqueta={accion === 'RECHAZAR' ? 'Motivo' : 'Comentario'}
        htmlFor="comentario-decision"
        obligatorio={accion !== 'APROBAR'}
        ayuda={conf.ayuda}
        error={errores.comentario}
      >
        {({ id, describedBy, invalido }) => (
          <AreaTexto
            id={id}
            rows={3}
            value={comentario}
            autoFocus={accion !== 'OBSERVAR' && !pideMonto}
            aria-describedby={describedBy}
            invalido={invalido}
            onChange={(e) => {
              setComentario(e.target.value);
              setErrores(({ comentario: _, ...resto }) => resto);
            }}
          />
        )}
      </Campo>
      <ErrorEnLinea error={error} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Boton variante="fantasma" onClick={onCerrar}>
          Volver
        </Boton>
        <Boton type="submit" variante={conf.variante} icono={conf.icono} disabled={enviando}>
          {enviando ? 'Enviando…' : conf.boton}
        </Boton>
      </div>
    </form>
  );
}
