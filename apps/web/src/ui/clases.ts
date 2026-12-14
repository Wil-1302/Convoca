/** Clases compartidas de controles y botones (fuera de los componentes, por fast refresh). */
import { cx } from './cx';

/**
 * principal: la accion principal de la pantalla (el unico uso del acento); al pasar el
 *   cursor brilla (es "lo activo").
 * secundario: capa elevada con borde. fantasma: solo texto.
 * aprobar / observar / rechazar: las tres decisiones de la bandeja (color de su estado).
 *
 * Los colores cambian sin transicion: solo se animan transform y opacity (la presion al
 * pulsar y el halo del principal).
 */
export type VarianteBoton =
  'principal' | 'secundario' | 'fantasma' | 'aprobar' | 'observar' | 'rechazar';

const VARIANTES: Record<VarianteBoton, string> = {
  principal:
    'brillo-hover bg-acento text-invertido border-acento font-semibold hover:bg-vivo hover:border-vivo disabled:bg-texto/25 disabled:border-transparent disabled:text-texto-2',
  secundario:
    'bg-elevada text-texto border-borde-fuerte hover:border-texto/45 hover:bg-texto/8 disabled:text-texto-3 disabled:border-borde',
  fantasma: 'bg-transparent text-texto border-transparent hover:bg-texto/8 disabled:text-texto-3',
  aprobar:
    'bg-aprobado text-invertido border-aprobado font-semibold hover:brightness-110 disabled:opacity-50',
  observar:
    'bg-elevada text-observado border-observado/60 hover:bg-observado/12 disabled:opacity-50',
  rechazar:
    'bg-elevada text-rechazado border-rechazado/60 hover:bg-rechazado/12 disabled:opacity-50',
};

export function clasesBoton({
  variante = 'secundario',
  ancho = false,
  soloIcono = false,
}: {
  variante?: VarianteBoton;
  ancho?: boolean;
  soloIcono?: boolean;
}): string {
  return cx(
    'se-presiona inline-flex min-h-11 items-center justify-center gap-2 rounded-control border font-medium',
    'disabled:cursor-not-allowed select-none',
    soloIcono ? 'min-w-11 px-0' : 'px-4',
    ancho && 'w-full',
    VARIANTES[variante],
  );
}

/** Campos de formulario: capa elevada (nivel 2), borde visible y foco cian. */
/** `compacto`: 14 px, para filtros en fila donde 15 no entra a 360 px. */
export const clasesControl = (conError: boolean, compacto = false) =>
  cx(
    'block min-h-11 w-full rounded-control border bg-elevada px-3 text-texto',
    compacto ? 'text-[14px]' : 'text-[15px]',
    'placeholder:text-texto-3',
    'disabled:cursor-not-allowed disabled:bg-texto/4 disabled:text-texto-3',
    conError
      ? 'border-rechazado/70 focus-visible:outline-rechazado'
      : 'border-borde-fuerte hover:border-texto/45 focus:border-acento',
  );

/** Tonos de los chips de estado. El texto va en tinta (AA sobre el fondo tenido); el icono y
 * el borde llevan el color. */
export type Tono = 'aprobado' | 'observado' | 'rechazado' | 'revision' | 'apoyo';

export const TONOS_CHIP: Record<Tono, { caja: string; icono: string }> = {
  aprobado: { caja: 'bg-aprobado/10 border-aprobado/30', icono: 'text-aprobado' },
  observado: { caja: 'bg-observado/10 border-observado/35', icono: 'text-observado' },
  rechazado: { caja: 'bg-rechazado/10 border-rechazado/30', icono: 'text-rechazado' },
  revision: { caja: 'bg-texto/6 border-borde', icono: 'text-texto-2' },
  apoyo: { caja: 'bg-apoyo/10 border-apoyo/30', icono: 'text-apoyo' },
};

export const clasesChip = (tono: Tono) =>
  cx(
    'inline-flex h-7 w-fit items-center gap-1.5 rounded-chip border px-2 text-[13px] font-medium whitespace-nowrap text-texto',
    TONOS_CHIP[tono].caja,
  );
