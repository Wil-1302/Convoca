import {
  AlertCircle,
  Check,
  ChevronDown,
  MessageSquareWarning,
  Paperclip,
  ScanSearch,
  X,
} from 'lucide-react';
import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { clasesControl } from './clases';
import { cx } from './cx';

/**
 * Campos de formulario. Cada control va dentro de <Campo>, que pone la etiqueta, la ayuda,
 * el error (con icono, no solo en rojo) y el estado "guardado" del borrador. Los controles
 * reenvian la ref para react-hook-form.
 */

/** La marca de un campo que hay que corregir: icono + texto, en el color de lo observado. */
export function MarcaPorCorregir() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-chip border border-observado/40 bg-observado/10 px-1.5 py-0.5 text-[12px] font-medium text-observado">
      <MessageSquareWarning aria-hidden className="size-3.5" />
      Por corregir
    </span>
  );
}

interface PropsCampo {
  etiqueta: string;
  obligatorio?: boolean;
  ayuda?: ReactNode;
  error?: string | undefined;
  guardado?: boolean;
  /**
   * El valor lo puso alguien mas (p. ej. una IA a partir de un enlace o un afiche) y una
   * persona tiene que mirarlo: muestra la marca «Revisar» hasta que se toca el campo.
   */
  revisar?: boolean;
  /**
   * Quien reviso la solicitud marco este campo para corregir: va resaltado (borde y marca
   * «Por corregir», no solo el color).
   */
  observado?: boolean;
  /** Para enlazar etiqueta y control; si falta se genera uno. */
  htmlFor?: string;
  children: (ids: { id: string; describedBy: string | undefined; invalido: boolean }) => ReactNode;
}

export function Campo({
  etiqueta,
  obligatorio = false,
  ayuda,
  error,
  guardado = false,
  revisar = false,
  observado = false,
  htmlFor,
  children,
}: PropsCampo) {
  const generado = useId();
  const id = htmlFor ?? generado;
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;
  const describedBy = [ayuda ? idAyuda : null, error ? idError : null].filter(Boolean).join(' ');
  return (
    <div
      data-observado={observado || undefined}
      className={cx(
        'flex flex-col gap-1.5',
        observado && 'rounded-control border border-observado/45 bg-observado/6 p-3',
      )}
    >
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[14px] font-medium">
          {etiqueta}
          {!obligatorio && <span className="font-normal text-texto-2"> (opcional)</span>}
        </label>
        {observado && <MarcaPorCorregir />}
        {revisar && (
          <span
            className="inline-flex items-center gap-1 rounded-chip border border-observado/40 bg-observado/10 px-1.5 py-0.5 text-[12px] font-medium text-observado"
            title="Este valor se completó solo: revísalo"
          >
            <ScanSearch aria-hidden className="size-3.5" />
            Revisar
          </span>
        )}
        {guardado && (
          <span className="inline-flex items-center gap-1 text-[12px] text-apoyo">
            <Check aria-hidden className="size-3.5" strokeWidth={2.5} />
            Guardado
          </span>
        )}
      </div>
      {children({ id, describedBy: describedBy || undefined, invalido: Boolean(error) })}
      {ayuda && !error && (
        <p id={idAyuda} className="text-[13px] text-texto-2">
          {ayuda}
        </p>
      )}
      {error && (
        <p id={idError} className="flex items-start gap-1.5 text-[13px] text-rechazado">
          <AlertCircle aria-hidden className="mt-px size-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

type ConError = { invalido?: boolean };

export const EntradaTexto = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & ConError
>(function EntradaTexto({ invalido = false, className, ...resto }, ref) {
  return (
    <input
      ref={ref}
      aria-invalid={invalido || undefined}
      className={cx(clasesControl(invalido), className)}
      {...resto}
    />
  );
});

export const EntradaFecha = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & ConError
>(function EntradaFecha({ invalido = false, className, type = 'date', ...resto }, ref) {
  return (
    <input
      ref={ref}
      type={type}
      aria-invalid={invalido || undefined}
      className={cx(clasesControl(invalido), 'tabular-nums', className)}
      {...resto}
    />
  );
});

export const AreaTexto = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & ConError
>(function AreaTexto({ invalido = false, className, rows = 4, ...resto }, ref) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalido || undefined}
      className={cx(clasesControl(invalido), 'py-2.5 leading-normal', className)}
      {...resto}
    />
  );
});

export const Selector = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement> &
    ConError & {
      /** 14 px y menos aire a la derecha: filtros en fila (la cartelera a 360 px). */
      compacto?: boolean;
      /** Clases de la caja que lo envuelve (la que ocupa la celda de una rejilla). */
      claseCaja?: string;
    }
>(function Selector(
  { invalido = false, compacto = false, claseCaja, className, children, ...resto },
  ref,
) {
  return (
    <div className={cx('relative', claseCaja)}>
      <select
        ref={ref}
        aria-invalid={invalido || undefined}
        className={cx(
          clasesControl(invalido, compacto),
          'appearance-none',
          compacto ? 'pr-8' : 'pr-10',
          className,
        )}
        {...resto}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden
        className={cx(
          'pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-texto-2',
          compacto ? 'right-2.5' : 'right-3',
        )}
      />
    </div>
  );
});

/** Si / no, como casilla grande (44 px de objetivo tactil). */
export const Casilla = forwardRef<
  HTMLInputElement,
  Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { texto: ReactNode }
>(function Casilla({ texto, className, id, ...resto }, ref) {
  const generado = useId();
  const propio = id ?? generado;
  return (
    <label
      htmlFor={propio}
      className={cx(
        'flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-borde bg-superficie px-3',
        'has-[:checked]:border-apoyo/60 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-texto/20',
        className,
      )}
    >
      <input
        ref={ref}
        id={propio}
        type="checkbox"
        className="size-5 shrink-0 accent-acento"
        {...resto}
      />
      <span className="text-[15px]">{texto}</span>
    </label>
  );
});

/**
 * Adjuntar un archivo: un boton grande con el nombre del que ya se subio. No es un input
 * controlado: avisa con onElegir y la pantalla sube el archivo.
 */
export function EntradaArchivo({
  id,
  nombreActual,
  subiendo = false,
  invalido = false,
  aceptar = 'application/pdf,image/png,image/jpeg',
  describedBy,
  onElegir,
  onQuitar,
}: {
  id: string;
  nombreActual: string | null;
  subiendo?: boolean;
  invalido?: boolean;
  aceptar?: string;
  describedBy?: string | undefined;
  onElegir: (archivo: File) => void;
  onQuitar?: () => void;
}) {
  return (
    <div
      className={cx(
        'flex min-h-11 items-center gap-3 rounded-control border border-dashed px-3 py-2',
        invalido ? 'border-rechazado/70' : 'border-borde-fuerte',
        nombreActual ? 'bg-superficie' : 'bg-transparent',
      )}
    >
      <Paperclip aria-hidden className="size-[18px] shrink-0 text-texto-2" />
      <span className="min-w-0 flex-1 truncate text-[14px]">
        {subiendo ? 'Subiendo…' : (nombreActual ?? 'Ningún archivo todavía')}
      </span>
      {nombreActual && onQuitar && !subiendo && (
        <button
          type="button"
          onClick={onQuitar}
          className="inline-flex size-11 items-center justify-center rounded-control text-texto-2 hover:bg-texto/6"
          aria-label="Quitar el archivo"
        >
          <X aria-hidden className="size-4" />
        </button>
      )}
      <label
        htmlFor={id}
        className={cx(
          'inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-control border border-borde bg-superficie px-3 text-[14px] font-medium',
          'hover:border-borde-fuerte has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-texto/20',
          subiendo && 'pointer-events-none opacity-50',
        )}
      >
        {nombreActual ? 'Cambiar' : 'Elegir archivo'}
        <input
          id={id}
          type="file"
          accept={aceptar}
          aria-describedby={describedBy}
          aria-invalid={invalido || undefined}
          className="sr-only"
          disabled={subiendo}
          onChange={(e) => {
            const archivo = e.target.files?.[0];
            if (archivo) onElegir(archivo);
            e.target.value = '';
          }}
        />
      </label>
    </div>
  );
}
