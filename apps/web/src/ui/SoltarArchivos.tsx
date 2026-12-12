import { FileUp } from 'lucide-react';
import { useId, useState } from 'react';
import { cx } from './cx';

/**
 * Zona para elegir o soltar varios archivos a la vez. No sube nada: avisa con onElegir y la
 * pantalla decide. Se marca al arrastrar encima (solo cambia el borde, sin animacion).
 */
export function SoltarArchivos({
  titulo,
  ayuda,
  aceptar,
  ocupado = false,
  onElegir,
}: {
  titulo: string;
  ayuda: string;
  aceptar: string;
  ocupado?: boolean;
  onElegir: (archivos: File[]) => void;
}) {
  const id = useId();
  const [encima, setEncima] = useState(false);
  return (
    <label
      htmlFor={id}
      onDragOver={(e) => {
        e.preventDefault();
        setEncima(true);
      }}
      onDragLeave={() => {
        setEncima(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setEncima(false);
        if (!ocupado && e.dataTransfer.files.length > 0) onElegir([...e.dataTransfer.files]);
      }}
      className={cx(
        'flex cursor-pointer flex-col items-center gap-2 rounded-tarjeta border border-dashed px-4 py-8 text-center',
        'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-acento/60',
        encima ? 'border-acento bg-acento/8' : 'border-borde-fuerte bg-superficie hover:bg-texto/4',
        ocupado && 'pointer-events-none opacity-60',
      )}
    >
      <FileUp aria-hidden className={cx('size-8', encima ? 'text-acento' : 'text-texto-2')} />
      <span className="font-medium">{ocupado ? 'Leyendo…' : titulo}</span>
      <span className="max-w-md text-[13px] text-texto-2">{ayuda}</span>
      <input
        id={id}
        type="file"
        multiple
        accept={aceptar}
        disabled={ocupado}
        className="sr-only"
        onChange={(e) => {
          const archivos = [...(e.target.files ?? [])];
          if (archivos.length > 0) onElegir(archivos);
          e.target.value = '';
        }}
      />
    </label>
  );
}
