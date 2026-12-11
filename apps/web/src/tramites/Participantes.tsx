import type { DetalleSolicitud, RolParticipante } from '@convoca/compartido';
import { Search, UserMinus, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useBuscarEstudiantes, useParticipantes } from '../api/consultas';
import { Boton } from '../ui/Boton';
import { EntradaTexto } from '../ui/Campos';
import { Bloque } from '../ui/Esqueleto';
import { ErrorEnLinea } from '../ui/MensajeError';
import { iniciales, nombre } from '../utils/formato';

const ROLES: Record<RolParticipante, string> = {
  LIDER: 'Quien la pide',
  INTEGRANTE: 'Integrante',
  DOCENTE_ACOMPANANTE: 'Docente acompañante',
};

/** Quienes van en la solicitud. El solicitante, si es editable, agrega y quita companeros. */
export function Participantes({
  detalle,
  editable,
}: {
  detalle: DetalleSolicitud;
  editable: boolean;
}) {
  const [busqueda, setBusqueda] = useState('');
  // Busca cuando dejas de escribir, no por tecla: la API limita las busquedas por minuto.
  const [buscado, setBuscado] = useState('');
  useEffect(() => {
    const espera = setTimeout(() => {
      setBuscado(busqueda);
    }, 300);
    return () => {
      clearTimeout(espera);
    };
  }, [busqueda]);
  const resultados = useBuscarEstudiantes(editable ? buscado : '');
  const cambio = useParticipantes(detalle.id);
  const ya = new Set(detalle.participantes.map((p) => p.usuario.id));

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y divide-borde rounded-control border border-borde bg-superficie">
        {detalle.participantes.map((p) => (
          <li key={p.usuario.id} className="flex min-h-14 items-center gap-3 px-3 py-2">
            <span
              aria-hidden
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-texto/8 text-[12px] font-semibold"
            >
              {iniciales(p.usuario)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{nombre(p.usuario)}</span>
              <span className="block text-[13px] text-texto-2 tabular-nums">
                {ROLES[p.rol]}
                {p.usuario.codigoAlumno && ` · ${p.usuario.codigoAlumno}`}
              </span>
            </span>
            {editable && p.rol !== 'LIDER' && (
              <Boton
                variante="fantasma"
                icono={UserMinus}
                aria-label={`Quitar a ${nombre(p.usuario)}`}
                disabled={cambio.isPending}
                onClick={() => {
                  cambio.mutate({ usuarioId: p.usuario.id, quitar: true });
                }}
              />
            )}
          </li>
        ))}
      </ul>

      {editable && (
        <div className="flex flex-col gap-2">
          <label htmlFor="buscar-companero" className="text-[14px] font-medium">
            Agregar a un compañero
          </label>
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-texto-2"
            />
            <EntradaTexto
              id="buscar-companero"
              type="search"
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value);
              }}
              placeholder="Nombre o código de alumno"
              className="pl-10"
              autoComplete="off"
            />
          </div>
          {busqueda.trim().length >= 2 &&
            (resultados.isPending || buscado !== busqueda ? (
              <Bloque className="h-11 w-full" />
            ) : resultados.isError ? (
              <ErrorEnLinea error={resultados.error} />
            ) : resultados.data.length === 0 ? (
              <p className="text-[14px] text-texto-2">
                No encontramos a nadie con ese nombre o código.
              </p>
            ) : (
              <ul className="flex flex-col gap-1">
                {resultados.data
                  .filter((p) => !ya.has(p.id))
                  .map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        disabled={cambio.isPending}
                        onClick={() => {
                          cambio.mutate(
                            { usuarioId: p.id },
                            {
                              onSuccess: () => {
                                setBusqueda('');
                              },
                            },
                          );
                        }}
                        className="flex min-h-11 w-full items-center gap-3 rounded-control border border-borde bg-superficie px-3 text-left hover:border-borde-fuerte"
                      >
                        <UserPlus aria-hidden className="size-4 text-apoyo" />
                        <span className="flex-1">{nombre(p)}</span>
                        {p.codigoAlumno && (
                          <span className="text-[13px] text-texto-2 tabular-nums">
                            {p.codigoAlumno}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
              </ul>
            ))}
          <ErrorEnLinea error={cambio.error} />
        </div>
      )}
    </div>
  );
}
