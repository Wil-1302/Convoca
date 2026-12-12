import { ImagePlus, RefreshCw, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { archivoDePortada, dibujarPortada, sobraAlto } from '../utils/portada';
import { Boton } from './Boton';
import { cx } from './cx';

/** Por debajo de este ancho la portada se vera borrosa: se avisa, pero se deja usar. */
const ANCHO_MINIMO = 800;

/**
 * Elegir la portada de un evento. La imagen se recorta a 1200x630 en el navegador (con un
 * control para mover el encuadre) y se reduce antes de subir: la vista previa es el mismo
 * canvas que se sube. `onCambio` recibe el archivo listo, o null si se quito.
 */
export function EntradaPortada({
  onCambio,
  error,
}: {
  onCambio: (archivo: Blob | null) => void;
  error?: string | undefined;
}) {
  const id = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [imagen, setImagen] = useState<ImageBitmap | null>(null);
  const [encuadre, setEncuadre] = useState(0.5);
  const [aviso, setAviso] = useState<string | null>(null);
  const [problema, setProblema] = useState<string | null>(null);

  // Cada cambio de imagen o encuadre redibuja la vista previa y prepara el archivo.
  useEffect(() => {
    if (!imagen || !canvas.current) return;
    const lienzo = canvas.current;
    dibujarPortada(lienzo, imagen, encuadre);
    let vigente = true;
    const espera = window.setTimeout(() => {
      void archivoDePortada(lienzo).then((archivo) => {
        if (!vigente) return;
        if (!archivo) setProblema('No pudimos reducir la imagen. Prueba con otra.');
        onCambio(archivo);
      });
    }, 150);
    return () => {
      vigente = false;
      window.clearTimeout(espera);
    };
    // onCambio cambia en cada render del formulario: no debe redibujar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imagen, encuadre]);

  async function elegir(archivo: File | undefined) {
    setProblema(null);
    setAviso(null);
    if (!archivo) return;
    try {
      const nueva = await createImageBitmap(archivo);
      imagen?.close();
      setImagen(nueva);
      setEncuadre(0.5);
      if (nueva.width < ANCHO_MINIMO)
        setAviso(
          `La imagen mide ${nueva.width} px de ancho: se verá borrosa. Si tienes una más grande, úsala.`,
        );
    } catch {
      setProblema('Ese archivo no es una imagen que podamos leer. Usa JPG, PNG o WebP.');
    }
  }

  function quitar() {
    imagen?.close();
    setImagen(null);
    setAviso(null);
    setProblema(null);
    if (entrada.current) entrada.current.value = '';
    onCambio(null);
  }

  const mensaje = problema ?? error;
  const vertical = imagen ? sobraAlto(imagen.width, imagen.height) : true;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[14px] font-medium">
          Portada <span className="font-normal text-texto-2">(opcional)</span>
        </label>
      </div>
      <input
        ref={entrada}
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-describedby={`${id}-ayuda`}
        onChange={(e) => void elegir(e.target.files?.[0])}
      />
      <div
        className={cx(
          'relative aspect-[1200/630] w-full overflow-hidden rounded-control border bg-elevada',
          mensaje ? 'border-rechazado' : 'border-borde-fuerte',
          !imagen && 'border-dashed',
        )}
      >
        <canvas
          ref={canvas}
          aria-label="Vista previa de la portada"
          className={cx('absolute inset-0 size-full', !imagen && 'hidden')}
        />
        {!imagen && (
          <label
            htmlFor={id}
            className="absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-2 p-4 text-center text-texto-2 hover:bg-texto/4"
          >
            <ImagePlus aria-hidden className="size-8 text-texto-3" />
            <span className="font-medium text-texto">Elige una imagen</span>
            <span className="text-[13px]">
              Se recorta a 1200 × 630, el tamaño que muestra WhatsApp.
            </span>
          </label>
        )}
      </div>
      {imagen && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="flex flex-1 items-center gap-3 text-[14px] text-texto-2">
            <span className="shrink-0">
              {vertical ? 'Encuadre vertical' : 'Encuadre horizontal'}
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(encuadre * 100)}
              onChange={(e) => {
                setEncuadre(Number(e.target.value) / 100);
              }}
              className="h-11 w-full accent-acento"
            />
          </label>
          <div className="flex gap-2">
            <Boton
              icono={RefreshCw}
              onClick={() => {
                entrada.current?.click();
              }}
            >
              Cambiar
            </Boton>
            <Boton variante="fantasma" icono={Trash2} onClick={quitar}>
              Quitar
            </Boton>
          </div>
        </div>
      )}
      {mensaje ? (
        <p className="text-[13px] text-rechazado" role="alert">
          {mensaje}
        </p>
      ) : (
        <p id={`${id}-ayuda`} className="text-[13px] text-texto-2">
          {aviso ??
            'JPG, PNG o WebP. Si no eliges una, Convoca dibuja una portada con el nombre del evento.'}
        </p>
      )}
    </div>
  );
}
