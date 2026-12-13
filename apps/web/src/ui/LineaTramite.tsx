import {
  NOMBRES_ROL,
  type Decision,
  type EstadoSolicitud,
  type FirmaSolicitud,
  type PasoTramite,
} from '@convoca/compartido';
import {
  Check,
  CircleDashed,
  Clock3,
  MessageSquareWarning,
  Send,
  SkipForward,
  X,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { fechaHora, nombre, precio } from '../utils/formato';
import { cx } from './cx';
import { variantesElemento, variantesLista } from './movimiento';

const DECISIONES: Record<
  Decision,
  { verbo: string; icono: LucideIcon; punto: string; texto: string }
> = {
  APROBADA: {
    verbo: 'Aprobó',
    icono: Check,
    punto: 'border border-aprobado bg-aprobado/15 text-aprobado',
    texto: 'text-aprobado',
  },
  OBSERVADA: {
    verbo: 'Observó',
    icono: MessageSquareWarning,
    punto: 'border border-observado bg-observado/15 text-observado',
    texto: 'text-observado',
  },
  RECHAZADA: {
    verbo: 'Rechazó',
    icono: X,
    punto: 'border border-rechazado bg-rechazado/15 text-rechazado',
    texto: 'text-rechazado',
  },
  OMITIDA: {
    verbo: 'Omitido',
    icono: SkipForward,
    punto: 'border border-borde-fuerte bg-texto/6 text-texto-2',
    texto: 'text-texto-2',
  },
};

interface Props {
  pasos: PasoTramite[];
  firmas: FirmaSolicitud[];
  estado: EstadoSolicitud;
  pasoActual: number | null;
  enviadaEn: string | null;
  /** Quien mira no es quien la pidio (bandeja): se habla en tercera persona. */
  solicitante?: string;
  /** Etiqueta de cada campo observable (de camposObservables), para nombrar los marcados. */
  etiquetas?: Record<string, string>;
}

/**
 * La cadena de una solicitud, en vertical: el envio y cada paso con sus firmas (quien,
 * cuando y su comentario). El paso que espera decision late suave; los que faltan van
 * atenuados, con el rol que firma; un paso OMITIDO va tachado, con su motivo. Un paso puede tener varias firmas (observo y despues aprobo).
 */
export function LineaTramite({
  pasos,
  firmas,
  estado,
  pasoActual,
  enviadaEn,
  solicitante,
  etiquetas = {},
}: Props) {
  const ordenados = [...pasos].sort((a, b) => a.orden - b.orden);
  const terminada = estado === 'RECHAZADA';

  return (
    <motion.ol
      className="relative flex flex-col"
      variants={variantesLista}
      initial="oculto"
      animate="visible"
    >
      <Nodo
        icono={enviadaEn ? Send : CircleDashed}
        punto={
          enviadaEn
            ? 'border border-texto/60 bg-texto/10 text-texto'
            : 'border border-dashed border-borde-fuerte text-texto-3'
        }
        titulo={
          enviadaEn
            ? solicitante
              ? `${solicitante} la envió`
              : 'Enviaste la solicitud'
            : 'Todavía no la envías'
        }
        detalle={enviadaEn ? fechaHora(enviadaEn) : 'Cuando la envíes, empieza la revisión.'}
        indice="Envío"
        tramo={enviadaEn ? 'hecho' : 'pendiente'}
        ultimo={ordenados.length === 0}
      />
      {ordenados.map((paso, i) => {
        const propias = firmas.filter((f) => f.paso === paso.orden);
        const esActual =
          paso.orden === pasoActual && (estado === 'ENVIADA' || estado === 'EN_REVISION');
        const esperaCorreccion = paso.orden === pasoActual && estado === 'OBSERVADA';
        const ultima = propias.at(-1);
        const decision = ultima ? DECISIONES[ultima.decision] : null;
        const rol = NOMBRES_ROL[paso.rolAprobador];
        const omitido = ultima?.decision === 'OMITIDA';

        return (
          <Nodo
            key={paso.orden}
            icono={esActual ? Clock3 : (decision?.icono ?? CircleDashed)}
            punto={
              esActual
                ? 'border border-vivo bg-vivo/15 text-vivo latido-vivo'
                : decision
                  ? decision.punto
                  : 'border border-dashed border-borde-fuerte text-texto-3'
            }
            titulo={
              <>
                {omitido ? (
                  <s className="decoration-texto-2">
                    {rol}
                    <span className="sr-only"> (omitido)</span>
                  </s>
                ) : (
                  rol
                )}
                {!paso.obligatorio && (
                  <span className="ml-2 rounded-chip border border-borde px-1.5 py-0.5 text-[12px] font-normal text-texto-2">
                    opcional
                  </span>
                )}
              </>
            }
            detalle={
              esActual
                ? 'Le toca revisarla ahora.'
                : esperaCorreccion
                  ? 'Espera que corrijas y reenvíes.'
                  : !decision && !terminada
                    ? `Falta: firma ${rol.toLowerCase()}`
                    : !decision
                      ? 'No llegó a este paso'
                      : null
            }
            atenuado={!decision && !esActual}
            indice={`Paso ${String(i + 1).padStart(2, '0')}`}
            tramo={decision && !esperaCorreccion ? 'hecho' : 'pendiente'}
            ultimo={i === ordenados.length - 1}
          >
            {propias.map((firma, j) => (
              <FirmaItem key={`${firma.paso}-${j}`} firma={firma} etiquetas={etiquetas} />
            ))}
          </Nodo>
        );
      })}
    </motion.ol>
  );
}

function FirmaItem({
  firma,
  etiquetas,
}: {
  firma: FirmaSolicitud;
  etiquetas: Record<string, string>;
}) {
  const d = DECISIONES[firma.decision];
  const omitida = firma.decision === 'OMITIDA';
  return (
    <div
      className={cx(
        'mt-2 rounded-control border px-3 py-2',
        omitida ? 'border-borde bg-texto/4' : 'border-borde bg-elevada',
      )}
    >
      <p className="text-[14px]">
        <span className={cx('font-semibold', d.texto)}>{d.verbo}</span>
        <span className="text-texto-2">
          {' · '}
          {firma.aprobador ? nombre(firma.aprobador) : 'El sistema'}
          {' · '}
          <time dateTime={firma.firmadaEn} className="font-cifra text-[13px] whitespace-nowrap">
            {fechaHora(firma.firmadaEn)}
          </time>
        </span>
      </p>
      {firma.comentario && (
        <p className={cx('mt-1 text-[14px]', omitida ? 'text-texto-2' : 'text-texto')}>
          {omitida ? `Motivo: ${firma.comentario}` : `«${firma.comentario}»`}
        </p>
      )}
      {firma.montoAprobado && (
        <p className="mt-1 text-[14px] text-texto-2">
          Monto aprobado:{' '}
          <span className="font-cifra font-semibold text-texto tabular-nums">
            {precio(firma.montoAprobado, 'PEN')}
          </span>
        </p>
      )}
      {firma.camposObservados.length > 0 && (
        <p className="mt-1 text-[13px] text-texto-2">
          Marcó para corregir:{' '}
          <span className="text-texto">
            {firma.camposObservados.map((c) => etiquetas[c] ?? c).join(', ')}
          </span>
        </p>
      )}
    </div>
  );
}

function Nodo({
  icono: Icono,
  punto,
  titulo,
  detalle,
  atenuado = false,
  indice,
  tramo,
  ultimo,
  children,
}: {
  icono: LucideIcon;
  punto: string;
  titulo: ReactNode;
  detalle?: ReactNode;
  atenuado?: boolean;
  /** Rotulo tecnico del nodo ("Envío", "Paso 02"), en monoespaciada. */
  indice: string;
  /** El tramo de riel que baja del nodo: solido si ya paso, punteado si falta. */
  tramo: 'hecho' | 'pendiente';
  ultimo: boolean;
  children?: ReactNode;
}) {
  return (
    <motion.li className="relative flex gap-3 pb-5 last:pb-0" variants={variantesElemento}>
      {!ultimo && (
        <span
          aria-hidden
          className={cx(
            'absolute top-9 bottom-1 left-[13px] border-l',
            tramo === 'hecho' ? 'border-texto/35' : 'border-dashed border-borde-fuerte',
          )}
        />
      )}
      <span
        aria-hidden
        className={cx(
          'relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full',
          punto,
        )}
      >
        <Icono className="size-4" strokeWidth={2.5} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-cifra text-[10.5px] tracking-[0.08em] text-texto-3 uppercase">
          {indice}
        </p>
        <p className={cx('font-medium', atenuado && 'text-texto-2')}>{titulo}</p>
        {detalle && <p className="text-[14px] text-texto-2">{detalle}</p>}
        {children}
      </div>
    </motion.li>
  );
}
