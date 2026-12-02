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
import { fechaHora, nombre } from '../utils/formato';
import { cx } from './cx';

const DECISIONES: Record<
  Decision,
  { verbo: string; icono: LucideIcon; punto: string; texto: string }
> = {
  APROBADA: {
    verbo: 'Aprobó',
    icono: Check,
    punto: 'bg-aprobado text-papel',
    texto: 'text-aprobado',
  },
  OBSERVADA: {
    verbo: 'Observó',
    icono: MessageSquareWarning,
    punto: 'bg-observado text-papel',
    texto: 'text-observado',
  },
  RECHAZADA: {
    verbo: 'Rechazó',
    icono: X,
    punto: 'bg-rechazado text-papel',
    texto: 'text-rechazado',
  },
  OMITIDA: {
    verbo: 'Omitido',
    icono: SkipForward,
    punto: 'bg-tinta/15 text-tinta/70',
    texto: 'text-tinta/70',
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
}

/**
 * La cadena de una solicitud, en vertical: el envio y cada paso con sus firmas (quien,
 * cuando y su comentario). El paso que espera decision late suave; un paso OMITIDO va en
 * gris con su motivo. Un paso puede tener varias firmas (observo y despues aprobo).
 */
export function LineaTramite({ pasos, firmas, estado, pasoActual, enviadaEn, solicitante }: Props) {
  const ordenados = [...pasos].sort((a, b) => a.orden - b.orden);
  const terminada = estado === 'RECHAZADA';

  return (
    <ol className="relative flex flex-col">
      <Nodo
        icono={enviadaEn ? Send : CircleDashed}
        punto={
          enviadaEn ? 'bg-tinta text-papel' : 'border border-dashed border-tinta/30 text-tinta/50'
        }
        titulo={
          enviadaEn
            ? solicitante
              ? `${solicitante} la envió`
              : 'Enviaste la solicitud'
            : 'Todavía no la envías'
        }
        detalle={enviadaEn ? fechaHora(enviadaEn) : 'Cuando la envíes, empieza la revisión.'}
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

        return (
          <Nodo
            key={paso.orden}
            icono={esActual ? Clock3 : (decision?.icono ?? CircleDashed)}
            punto={
              esActual
                ? 'bg-papel border-2 border-tinta text-tinta animate-latido'
                : decision
                  ? decision.punto
                  : 'border border-dashed border-tinta/30 text-tinta/50'
            }
            titulo={
              <>
                {rol}
                {!paso.obligatorio && (
                  <span className="ml-2 rounded-chip border border-tinta/15 px-1.5 py-0.5 text-[12px] font-normal text-tinta/70">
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
                    ? 'Pendiente'
                    : !decision
                      ? 'No llegó a este paso'
                      : null
            }
            atenuado={!decision && !esActual}
            ultimo={i === ordenados.length - 1}
          >
            {propias.map((firma, j) => (
              <FirmaItem key={`${firma.paso}-${j}`} firma={firma} />
            ))}
          </Nodo>
        );
      })}
    </ol>
  );
}

function FirmaItem({ firma }: { firma: FirmaSolicitud }) {
  const d = DECISIONES[firma.decision];
  const omitida = firma.decision === 'OMITIDA';
  return (
    <div
      className={cx(
        'mt-2 rounded-control border px-3 py-2',
        omitida ? 'border-tinta/10 bg-tinta/4' : 'border-tinta/12 bg-papel',
      )}
    >
      <p className="text-[14px]">
        <span className={cx('font-semibold', d.texto)}>{d.verbo}</span>
        <span className="text-tinta/70">
          {' · '}
          {firma.aprobador ? nombre(firma.aprobador) : 'El sistema'}
          {' · '}
          <time dateTime={firma.firmadaEn} className="whitespace-nowrap tabular-nums">
            {fechaHora(firma.firmadaEn)}
          </time>
        </span>
      </p>
      {firma.comentario && (
        <p className={cx('mt-1 text-[14px]', omitida ? 'text-tinta/70' : 'text-tinta')}>
          {omitida ? firma.comentario : `«${firma.comentario}»`}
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
  ultimo,
  children,
}: {
  icono: LucideIcon;
  punto: string;
  titulo: ReactNode;
  detalle?: ReactNode;
  atenuado?: boolean;
  ultimo: boolean;
  children?: ReactNode;
}) {
  return (
    <motion.li
      className="relative flex gap-3 pb-5 last:pb-0"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
    >
      {!ultimo && (
        <span aria-hidden className="absolute top-8 bottom-0 left-[13px] w-px bg-tinta/15" />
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
      <div className="min-w-0 flex-1 pt-0.5">
        <p className={cx('font-medium', atenuado && 'text-tinta/70')}>{titulo}</p>
        {detalle && <p className="text-[14px] text-tinta/70">{detalle}</p>}
        {children}
      </div>
    </motion.li>
  );
}
