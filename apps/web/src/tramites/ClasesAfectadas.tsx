import { ErrorApi } from '../api/cliente';
import { useClasesAfectadas } from '../api/consultas';
import { Bloque, Cargando } from '../ui/Esqueleto';
import { MensajeError } from '../ui/MensajeError';
import { AgendaClases } from '../ui/AgendaClases';

/** Las clases que se pierden, como agenda por dia, calculadas con lo guardado en la solicitud. */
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

  return <AgendaClases datos={consulta.data} />;
}
