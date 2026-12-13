import type { EventoResumen } from '@convoca/compartido';
import { PORTADA } from '@convoca/compartido';
import { memo, useState } from 'react';
import { imagenDelPatron, type DatosPortada } from '../utils/patron-portada';
import { MODALIDADES, TIPOS_EVENTO } from './catalogos';
import { cx } from './cx';

const ANCHO = PORTADA.ancho;
const ALTO = PORTADA.alto;

/**
 * Portadas de los eventos. Siempre ocupan su caja de 1200x630 (aspect-ratio): la imagen nunca
 * empuja el diseno al cargar.
 *
 * - "ancha": la subida en Convoca, recortada a 1200x630 en el navegador.
 * - "logo": la imagen de la fuente (en Devpost, un cuadrado): entera, sobre la generada.
 * - sin imagen, o si la imagen no carga: la portada generada.
 */

type EtiquetaTitulo = 'p' | 'h2' | 'h3';

interface OpcionesTexto {
  /** El nombre del evento abajo a la izquierda, sobre tinta. */
  conTitulo?: boolean;
  /** Con que etiqueta va el nombre: h3 cuando hace de titulo de la tarjeta. */
  etiquetaTitulo?: EtiquetaTitulo;
  /** "HACKATÓN · PRESENCIAL" sobre el nombre (quitarlo donde ya se dice al lado). */
  rotulo?: boolean;
}

/**
 * Portada generada: un patron propio del tipo de evento, en el color de su modalidad, con un
 * solo trazo en cian, y el nombre del evento sobre tinta (un degradado apaga el patron ahi).
 */
export const PortadaGenerada = memo(function PortadaGenerada({
  evento,
  conTitulo = false,
  etiquetaTitulo: Titulo = 'p',
  rotulo = true,
  className,
}: OpcionesTexto & {
  evento: DatosPortada;
  className?: string;
}) {
  return (
    <div
      className={cx(
        'relative isolate aspect-[1200/630] w-full overflow-hidden bg-fondo [container-type:inline-size]',
        className,
      )}
    >
      <img
        alt=""
        src={imagenDelPatron(evento)}
        width={ANCHO}
        height={ALTO}
        decoding="async"
        className="absolute inset-0 size-full object-cover"
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(to_right,var(--fondo)_28%,transparent_70%),linear-gradient(to_top,var(--fondo)_4%,transparent_45%)]"
      />
      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1.5 p-4 sm:p-6">
        {rotulo && (
          <p className="font-cifra text-[11px] tracking-[0.08em] text-texto-2 uppercase">
            {TIPOS_EVENTO[evento.tipo]} · {MODALIDADES[evento.modalidad].texto}
          </p>
        )}
        {conTitulo && (
          <Titulo className="line-clamp-3 max-w-[66%] font-titulo text-[clamp(20px,4.6cqw,40px)] leading-[1.1] font-semibold tracking-[-0.01em] text-texto">
            {evento.titulo}
          </Titulo>
        )}
      </div>
    </div>
  );
});

/**
 * La portada de un evento, con la imagen que tenga o la generada. `prioridad` para la que se
 * ve sin hacer scroll (el destacado, el detalle): se pide de inmediato; el resto, al asomar.
 */
export function PortadaEvento({
  evento,
  conTitulo = false,
  etiquetaTitulo,
  rotulo,
  prioridad = false,
  className,
}: OpcionesTexto & {
  evento: DatosPortada & Pick<EventoResumen, 'portada'>;
  prioridad?: boolean;
  className?: string;
}) {
  const [fallo, setFallo] = useState(false);
  const portada = fallo ? null : evento.portada;
  const carga = prioridad ? 'eager' : 'lazy';
  const alFallar = () => {
    setFallo(true);
  };

  if (portada?.forma === 'ancha') {
    return (
      <div className={cx('relative aspect-[1200/630] w-full overflow-hidden bg-fondo', className)}>
        <img
          src={portada.url}
          alt=""
          width={ANCHO}
          height={ALTO}
          loading={carga}
          decoding="async"
          fetchPriority={prioridad ? 'high' : 'auto'}
          onError={alFallar}
          className="absolute inset-0 size-full object-cover"
        />
      </div>
    );
  }
  if (portada?.forma === 'logo') {
    return (
      <div className={cx('relative', className)}>
        <PortadaGenerada evento={evento} rotulo={rotulo} className="h-full" />
        <div className="absolute inset-0 flex items-center justify-end p-[6%]">
          <img
            src={portada.url}
            alt=""
            width={300}
            height={300}
            loading={carga}
            decoding="async"
            onError={alFallar}
            className="aspect-square h-[64%] w-auto rounded-tarjeta border border-borde-fuerte bg-superficie object-contain"
          />
        </div>
      </div>
    );
  }
  return (
    <PortadaGenerada
      evento={evento}
      conTitulo={conTitulo}
      etiquetaTitulo={etiquetaTitulo}
      rotulo={rotulo}
      className={className}
    />
  );
}
