import { MessageSquareWarning, PenLine } from 'lucide-react';
import { fechaHora } from '../utils/formato';
import { Boton } from './Boton';

/**
 * Lo unico que depende del estudiante: la observacion de quien reviso, arriba y bien visible,
 * con «Corregir», que abre el formulario en el paso que corresponde.
 */
export function AvisoObservacion({
  quien,
  rol,
  comentario,
  cuando,
  paso,
  onCorregir,
}: {
  quien: string;
  /** Con que rol firmo ("Tutor", "Dirección"). */
  rol: string;
  comentario: string | null;
  cuando: string;
  /** Nombre del paso del formulario al que lleva «Corregir» ("Datos", "Documentos"). */
  paso: string;
  onCorregir?: () => void;
}) {
  return (
    <section
      aria-labelledby="titulo-observacion"
      className="flex flex-col gap-3 rounded-tarjeta border border-observado/50 bg-observado/8 p-4 sm:flex-row sm:items-start"
    >
      <MessageSquareWarning aria-hidden className="size-6 shrink-0 text-observado" />
      <div className="min-w-0 flex-1">
        <p className="font-cifra text-[11px] tracking-[0.08em] text-observado uppercase">
          Te toca a ti
        </p>
        <h2 id="titulo-observacion" className="mt-0.5 text-[18px]">
          {quien} ({rol}) pidió correcciones
        </h2>
        {comentario && <p className="mt-2 text-[16px]">«{comentario}»</p>}
        <p className="mt-2 text-[13px] text-texto-2">
          <time className="font-cifra">{fechaHora(cuando)}</time> · Corrige y reenvíala: vuelve al
          mismo paso, sin empezar de cero.
        </p>
      </div>
      {onCorregir && (
        <Boton variante="principal" icono={PenLine} onClick={onCorregir} className="sm:self-center">
          Corregir
          <span className="sr-only"> en el paso {paso}</span>
        </Boton>
      )}
    </section>
  );
}
