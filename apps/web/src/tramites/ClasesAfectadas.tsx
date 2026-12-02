import { CalendarX2 } from 'lucide-react';
import { ErrorApi } from '../api/cliente';
import { useClasesAfectadas } from '../api/consultas';
import { Bloque, Cargando } from '../ui/Esqueleto';
import { MensajeError } from '../ui/MensajeError';
import { fechaCorta, nombre, plural } from '../utils/formato';

/** "Se pierden 14 clases de 5 cursos", y el detalle por participante. */
export function ClasesAfectadas({ solicitudId }: { solicitudId: number }) {
  const consulta = useClasesAfectadas(solicitudId);

  if (consulta.isPending) {
    return (
      <Cargando etiqueta="Calculando las clases afectadas">
        <div className="flex flex-col gap-2">
          <Bloque className="h-5 w-56" />
          <Bloque className="h-14 w-full" />
        </div>
      </Cargando>
    );
  }
  if (consulta.isError) {
    // Quien ve la solicitud pero no firma su cadena no ve las clases: no es un error.
    if (consulta.error instanceof ErrorApi && consulta.error.status === 403) return null;
    return (
      <MensajeError
        error={consulta.error}
        titulo="No pudimos calcular las clases afectadas"
        onReintentar={() => void consulta.refetch()}
      />
    );
  }

  const { total, participantes, origen } = consulta.data;
  if (origen === 'SIN_FECHAS') {
    return (
      <p className="text-[14px] text-tinta/70">
        Cuando indiques las fechas de salida y retorno, aquí verás las clases que se pierden.
      </p>
    );
  }
  if (total.clases === 0) {
    return (
      <p className="flex items-center gap-2 text-[14px]">
        <CalendarX2 aria-hidden className="size-4 text-apoyo" />
        No se pierde ninguna clase en esas fechas.
      </p>
    );
  }

  const varios = participantes.length > 1;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[17px] font-medium">
        Se pierden <span className="tabular-nums">{plural(total.clases, 'clase', 'clases')}</span>{' '}
        de <span className="tabular-nums">{plural(total.cursos, 'curso', 'cursos')}</span>
        {origen === 'EVENTO' && (
          <span className="font-normal text-tinta/70"> (según las fechas del evento)</span>
        )}
      </p>
      {participantes.map(({ usuario, clases }) => (
        <details
          key={usuario.id}
          open={!varios}
          className="rounded-control border border-tinta/12 bg-papel open:pb-2"
        >
          <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 font-medium">
            {nombre(usuario)}
            <span className="text-[13px] font-normal text-tinta/70 tabular-nums">
              {plural(clases.length, 'clase', 'clases')}
            </span>
          </summary>
          {clases.length > 0 && (
            <ul className="flex flex-col divide-y divide-tinta/8 px-3">
              {clases.map((c, i) => (
                <li
                  key={`${c.curso.id}-${c.fecha}-${i}`}
                  className="flex flex-wrap justify-between gap-x-3 py-2 text-[14px]"
                >
                  <span className="min-w-0">
                    <span className="font-medium">{c.curso.nombre}</span>
                    <span className="block text-[13px] text-tinta/70">{nombre(c.docente)}</span>
                  </span>
                  <span className="text-tinta/75 tabular-nums">
                    {fechaCorta(c.fecha)} · {c.horaInicio}–{c.horaFin}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </details>
      ))}
    </div>
  );
}
