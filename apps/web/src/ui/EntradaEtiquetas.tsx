import { Check, Plus, X } from 'lucide-react';
import { useId, useState } from 'react';
import { Boton } from './Boton';
import { clasesControl } from './clases';
import { cx } from './cx';

/**
 * Elegir varias etiquetas (intereses, tecnologias): sugerencias que se marcan con un toque y
 * un campo para escribir otras. Lo elegido va arriba, cada una con su boton para quitarla.
 */
export function EntradaEtiquetas({
  etiqueta,
  valor,
  onCambiar,
  sugerencias,
  maximo = 15,
}: {
  etiqueta: string;
  valor: string[];
  onCambiar: (valor: string[]) => void;
  sugerencias: readonly string[];
  maximo?: number;
}) {
  const id = useId();
  const [texto, setTexto] = useState('');
  const lleno = valor.length >= maximo;
  const tiene = (e: string) => valor.some((v) => v.toLowerCase() === e.toLowerCase());

  const agregar = (e: string) => {
    const limpio = e.trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!limpio || tiene(limpio) || lleno) return;
    onCambiar([...valor, limpio]);
  };
  const quitar = (e: string) => {
    onCambiar(valor.filter((v) => v !== e));
  };

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-[14px] font-medium">
        {etiqueta} <span className="font-normal text-texto-2">(opcional)</span>
      </legend>
      {valor.length > 0 && (
        <ul aria-label={`${etiqueta} elegidos`} className="flex flex-wrap gap-1.5">
          {valor.map((e) => (
            <li
              key={e}
              className="inline-flex h-8 items-center gap-1 rounded-chip border border-acento/50 bg-acento/10 pl-2.5 text-[14px]"
            >
              {e}
              <button
                type="button"
                onClick={() => {
                  quitar(e);
                }}
                aria-label={`Quitar ${e}`}
                className="-my-2 inline-flex size-11 items-center justify-center text-texto-2 hover:text-texto"
              >
                <X aria-hidden className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-1.5">
        {sugerencias
          .filter((s) => !tiene(s))
          .map((s) => (
            <button
              key={s}
              type="button"
              disabled={lleno}
              onClick={() => {
                agregar(s);
              }}
              className="se-presiona inline-flex min-h-9 items-center gap-1 rounded-chip border border-borde-fuerte px-2.5 text-[14px] text-texto-2 hover:bg-texto/6 hover:text-texto disabled:text-texto-3"
            >
              <Plus aria-hidden className="size-3.5" />
              {s}
            </button>
          ))}
      </div>
      <div className="flex gap-2">
        <label htmlFor={id} className="sr-only">
          Otra opción para {etiqueta.toLowerCase()}
        </label>
        <input
          id={id}
          value={texto}
          maxLength={40}
          disabled={lleno}
          placeholder={lleno ? `Máximo ${maximo}` : 'Escribe otra y pulsa Agregar'}
          onChange={(e) => {
            setTexto(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              agregar(texto);
              setTexto('');
            }
          }}
          className={cx(clasesControl(false), 'flex-1')}
        />
        <Boton
          icono={valor.length && !texto ? Check : Plus}
          disabled={lleno || !texto.trim()}
          onClick={() => {
            agregar(texto);
            setTexto('');
          }}
        >
          Agregar
        </Boton>
      </div>
    </fieldset>
  );
}
