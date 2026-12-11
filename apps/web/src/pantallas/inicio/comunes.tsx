import type { CierreProximo } from '@convoca/compartido';
import { Timer } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { MODALIDADES, TIPOS_EVENTO } from '../../ui/catalogos';
import { Bloque, Cargando } from '../../ui/Esqueleto';
import { CuentaRegresiva } from '../../ui/mando/CuentaRegresiva';
import { Pieza } from '../../ui/mando/Pieza';
import { MensajeError } from '../../ui/MensajeError';
import { Vacio } from '../../ui/Vacio';
import { cx } from '../../ui/cx';
import { BotonEnlace } from '../../ui/Boton';

/** Rejilla del tablero: una columna en movil, dos desde md. */
export function Rejilla({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 sm:gap-4 md:grid-cols-2">{children}</div>;
}

/** Proximos cierres de inscripcion, cada uno con su cuenta regresiva. */
export function PiezaCierres({ cierres }: { cierres: CierreProximo[] }) {
  return (
    <Pieza
      id="pieza-cierres"
      etiqueta="Próximos cierres"
      accesorio={<Timer aria-hidden className="size-4 text-tinta/50" />}
      enlace={{ a: '/cartelera', texto: 'Ver la cartelera' }}
    >
      {cierres.length === 0 ? (
        <Vacio
          ilustracion="calendario"
          titulo="No hay inscripciones abiertas"
          className="border-tinta/15 py-6"
          accion={<BotonEnlace to="/eventos/nuevo">Publicar un evento</BotonEnlace>}
        >
          Cuando se publique una convocatoria con fecha de cierre, la verás contar aquí.
        </Vacio>
      ) : (
        <ul className="flex flex-col divide-y divide-tinta/8">
          {cierres.map((c) => (
            <li key={c.eventoId}>
              <Link
                to={`/eventos/${c.eventoId}`}
                className="flex min-h-14 items-center gap-3 py-2 hover:text-tinta"
              >
                <span
                  aria-hidden
                  className={cx('h-9 w-1 shrink-0 rounded-full', MODALIDADES[c.modalidad].franja)}
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[14px] font-medium">{c.titulo}</span>
                  <span className="text-[12px] text-tinta/60">
                    {TIPOS_EVENTO[c.tipo]} · {MODALIDADES[c.modalidad].texto}
                  </span>
                </span>
                <span className="flex flex-col items-end">
                  <CuentaRegresiva hasta={c.cierra} />
                  <span className="text-[11px] text-tinta/55">para el cierre</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Pieza>
  );
}

/** Esqueleto del tablero mientras llega: el dato principal y cuatro piezas. */
export function EsqueletoTablero() {
  return (
    <Cargando etiqueta="Cargando tu tablero">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 rounded-tarjeta border border-tinta/10 bg-papel/70 p-6">
          <Bloque className="h-3 w-32" />
          <Bloque className="h-16 w-40" />
          <Bloque className="h-4 w-72 max-w-full" />
        </div>
        <Rejilla>
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="flex h-56 flex-col gap-3 rounded-tarjeta border border-tinta/10 bg-papel/70 p-5"
            >
              <Bloque className="h-3 w-28" />
              <Bloque className="h-full w-full" />
            </div>
          ))}
        </Rejilla>
      </div>
    </Cargando>
  );
}

export function ErrorTablero({ error, reintentar }: { error: unknown; reintentar: () => void }) {
  return (
    <MensajeError error={error} titulo="No pudimos cargar tu tablero" onReintentar={reintentar} />
  );
}
