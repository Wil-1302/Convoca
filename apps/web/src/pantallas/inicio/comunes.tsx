import type { CierreProximo } from '@convoca/compartido';
import { CalendarX2, Timer } from 'lucide-react';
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

/**
 * Hoy no cae en ningun periodo academico cargado: las cifras del periodo van en cero y se
 * dice por que. A quien puede cargarlos (admin y direccion), el enlace para hacerlo.
 */
export function AvisoSinPeriodo({ puedeCargar }: { puedeCargar: boolean }) {
  return (
    <section
      aria-labelledby="titulo-sin-periodo"
      className="flex flex-col gap-3 rounded-tarjeta border border-observado/45 bg-observado/8 p-4 sm:flex-row sm:items-center"
    >
      <CalendarX2 aria-hidden className="size-6 shrink-0 text-observado" />
      <div className="min-w-0 flex-1">
        <h2 id="titulo-sin-periodo" className="text-[17px]">
          No hay un periodo académico cargado para hoy
        </h2>
        <p className="mt-1 text-[14px] text-texto-2">
          Las cifras del semestre quedan en cero hasta que dirección cargue sus fechas.
        </p>
      </div>
      {puedeCargar && <BotonEnlace to="/admin/periodos">Cargar periodos</BotonEnlace>}
    </section>
  );
}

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
      accesorio={<Timer aria-hidden className="size-4 text-texto-3" />}
      enlace={{ a: '/cartelera', texto: 'Ver la cartelera' }}
    >
      {cierres.length === 0 ? (
        <Vacio
          ilustracion="inscripciones"
          titulo="No hay inscripciones abiertas"
          className="border-borde py-6"
          accion={<BotonEnlace to="/eventos/nuevo">Publicar un evento</BotonEnlace>}
        >
          Cuando se publique una convocatoria con fecha de cierre, la verás contar aquí.
        </Vacio>
      ) : (
        <ul className="flex flex-col divide-y divide-borde">
          {cierres.map((c) => (
            <li key={c.eventoId}>
              <Link
                to={`/eventos/${c.eventoId}`}
                className="flex min-h-14 items-center gap-3 py-2 hover:text-texto"
              >
                <span
                  aria-hidden
                  className={cx('h-9 w-1 shrink-0 rounded-full', MODALIDADES[c.modalidad].franja)}
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[14px] font-medium">{c.titulo}</span>
                  <span className="text-[12px] text-texto-2">
                    {TIPOS_EVENTO[c.tipo]} · {MODALIDADES[c.modalidad].texto}
                  </span>
                </span>
                <span className="flex flex-col items-end">
                  <CuentaRegresiva hasta={c.cierra} />
                  <span className="text-[11px] text-texto-2">para el cierre</span>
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
        <div className="flex flex-col gap-3 rounded-tarjeta border border-borde bg-superficie p-6">
          <Bloque className="h-3 w-32" />
          <Bloque className="h-16 w-40" />
          <Bloque className="h-4 w-72 max-w-full" />
        </div>
        <Rejilla>
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="flex h-56 flex-col gap-3 rounded-tarjeta border border-borde bg-superficie p-5"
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
