export function Aviso({ texto }: { texto: string }) {
  return (
    <div role="alert" className="aviso-error">
      {texto}
    </div>
  );
}

export function Cargando() {
  return (
    <div className="cargando" aria-live="polite">
      Cargando información…
    </div>
  );
}

export function Vacio({ texto }: { texto: string }) {
  return (
    <div className="vacio">
      <span>◇</span>
      <p>{texto}</p>
    </div>
  );
}
