import { Eye, EyeOff } from 'lucide-react';
import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import { EntradaTexto } from './Campos';

/** Contrasena con el boton para verla (44 px). */
export const EntradaClave = forwardRef<
  HTMLInputElement,
  Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { invalido?: boolean }
>(function EntradaClave(props, ref) {
  const [ver, setVer] = useState(false);
  return (
    <div className="relative">
      <EntradaTexto ref={ref} type={ver ? 'text' : 'password'} className="pr-12" {...props} />
      <button
        type="button"
        onClick={() => {
          setVer((v) => !v);
        }}
        aria-label={ver ? 'Ocultar la contraseña' : 'Mostrar la contraseña'}
        className="absolute top-0 right-0 inline-flex size-11 items-center justify-center text-texto-2 hover:text-texto"
      >
        {ver ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
      </button>
    </div>
  );
});
