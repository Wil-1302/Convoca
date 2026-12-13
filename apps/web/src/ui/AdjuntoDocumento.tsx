import { FileText, FileUp, RefreshCw, Trash2 } from 'lucide-react';
import { useState, type DragEvent } from 'react';
import { cx } from './cx';

export interface VistaPrevia {
  url: string;
  tipo: 'pdf' | 'imagen';
}

function EnlacePdf({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="flex min-h-14 items-center justify-center gap-2 text-[14px] text-acento underline-offset-4 hover:underline"
    >
      <FileText aria-hidden className="size-4" />
      Abrir el PDF para revisarlo
    </a>
  );
}

const tamano = (bytes: number | null): string | null =>
  bytes === null
    ? null
    : bytes < 1024 * 1024
      ? `${Math.max(1, Math.round(bytes / 1024))} KB`
      : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;

/**
 * Un documento de la solicitud: zona para soltar el archivo (o tocar y elegirlo en el
 * celular), su vista previa (PDF o imagen), el avance de la subida y quitar o cambiar. No sube
 * nada: avisa con onElegir y la pantalla sube. Que el archivo sea de verdad un PDF o una imagen
 * lo revisa la API por sus bytes; el error llega por `Campo`.
 */
export function AdjuntoDocumento({
  id,
  nombre,
  tamanoBytes = null,
  vistaPrevia = null,
  progreso = null,
  invalido = false,
  describedBy,
  aceptar = 'application/pdf,image/png,image/jpeg',
  onElegir,
  onQuitar,
}: {
  id: string;
  /** Nombre del archivo ya adjunto, o null si todavia no hay. */
  nombre: string | null;
  tamanoBytes?: number | null;
  vistaPrevia?: VistaPrevia | null;
  /** 0 a 1 mientras sube; null si no esta subiendo. */
  progreso?: number | null;
  invalido?: boolean;
  describedBy?: string | undefined;
  aceptar?: string;
  onElegir: (archivo: File) => void;
  onQuitar?: (() => void) | undefined;
}) {
  const [encima, setEncima] = useState(false);
  const subiendo = progreso !== null;
  const entrada = (
    <input
      id={id}
      type="file"
      accept={aceptar}
      aria-describedby={describedBy}
      aria-invalid={invalido || undefined}
      disabled={subiendo}
      className="sr-only"
      onChange={(e) => {
        const archivo = e.target.files?.[0];
        if (archivo) onElegir(archivo);
        e.target.value = '';
      }}
    />
  );
  const soltar = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setEncima(true);
    },
    onDragLeave: () => {
      setEncima(false);
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setEncima(false);
      const archivo = e.dataTransfer.files[0];
      if (archivo && !subiendo) onElegir(archivo);
    },
  };

  const barra = subiendo && (
    <div className="flex items-center gap-3" role="status">
      <div
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-texto/10"
        role="progressbar"
        aria-label="Subiendo el archivo"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progreso * 100)}
      >
        <div
          className="h-full origin-left bg-acento transition-transform duration-150"
          style={{ transform: `scaleX(${progreso})` }}
        />
      </div>
      <span className="font-cifra text-[12px] text-texto-2 tabular-nums">
        {Math.round(progreso * 100)} %
      </span>
    </div>
  );

  if (!nombre) {
    return (
      <div className="flex flex-col gap-2">
        <label
          htmlFor={id}
          {...soltar}
          className={cx(
            'flex cursor-pointer flex-col items-center gap-1.5 rounded-tarjeta border border-dashed px-4 py-6 text-center',
            'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-acento/60',
            encima
              ? 'border-acento bg-acento/8'
              : invalido
                ? 'border-rechazado/70 bg-superficie'
                : 'border-borde-fuerte bg-superficie hover:bg-texto/4',
            subiendo && 'pointer-events-none opacity-70',
          )}
        >
          <FileUp aria-hidden className={cx('size-7', encima ? 'text-acento' : 'text-texto-2')} />
          <span className="font-medium">
            <span className="hidden md:inline">Arrastra el archivo aquí o elígelo</span>
            <span className="md:hidden">Toca para elegir el archivo</span>
          </span>
          <span className="text-[13px] text-texto-2">PDF, PNG o JPG · hasta 10 MB</span>
          {entrada}
        </label>
        {barra}
      </div>
    );
  }

  return (
    <div
      {...soltar}
      className={cx(
        'flex flex-col gap-3 rounded-tarjeta border bg-superficie p-3',
        encima ? 'border-acento' : invalido ? 'border-rechazado/70' : 'border-borde',
      )}
    >
      <div className="flex items-center gap-3">
        <FileText aria-hidden className="size-5 shrink-0 text-texto-2" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-medium">{nombre}</p>
          {tamano(tamanoBytes) && (
            <p className="font-cifra text-[12px] text-texto-2">{tamano(tamanoBytes)}</p>
          )}
        </div>
        {onQuitar && !subiendo && (
          <button
            type="button"
            onClick={onQuitar}
            aria-label={`Quitar ${nombre}`}
            className="inline-flex size-11 items-center justify-center rounded-control text-texto-2 hover:bg-texto/6"
          >
            <Trash2 aria-hidden className="size-4" />
          </button>
        )}
        <label
          htmlFor={id}
          className={cx(
            'inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-control border border-borde bg-elevada px-3 text-[14px] font-medium',
            'hover:border-borde-fuerte has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-acento/60',
            subiendo && 'pointer-events-none opacity-50',
          )}
        >
          <RefreshCw aria-hidden className="size-4" />
          Cambiar
          {entrada}
        </label>
      </div>
      {barra}
      {vistaPrevia && (
        <div className="overflow-hidden rounded-control border border-borde bg-elevada">
          {vistaPrevia.tipo === 'imagen' ? (
            <img
              src={vistaPrevia.url}
              alt={`Vista previa de ${nombre}`}
              className="mx-auto max-h-64 w-auto object-contain"
            />
          ) : (
            <>
              {/* Los navegadores de celular no muestran un PDF incrustado: alli, un enlace. */}
              <object
                data={vistaPrevia.url}
                type="application/pdf"
                aria-label={`Vista previa de ${nombre}`}
                className="hidden h-72 w-full md:block"
              >
                <EnlacePdf url={vistaPrevia.url} />
              </object>
              <div className="md:hidden">
                <EnlacePdf url={vistaPrevia.url} />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
