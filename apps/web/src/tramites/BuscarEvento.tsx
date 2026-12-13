import { useEffect, useState } from 'react';
import { useEventosParaTramite } from '../api/consultas';
import { SelectorBuscable, type OpcionBuscable } from '../ui/SelectorBuscable';
import { hoyEnLima, rangoFechas } from '../utils/formato';

/**
 * Elegir el evento de un tramite buscando entre todos los que siguen en pie (de los tipos
 * que ese tramite admite), no solo los de la primera pagina de la cartelera.
 */
export function BuscarEvento({
  id,
  tiposEvento,
  valor,
  invalido,
  describedBy,
  permiteNinguno,
  onElegir,
}: {
  id: string;
  tiposEvento: readonly string[];
  valor: OpcionBuscable | null;
  invalido?: boolean;
  describedBy?: string | undefined;
  permiteNinguno?: boolean;
  onElegir: (opcion: OpcionBuscable | null) => void;
}) {
  const [busqueda, setBusqueda] = useState('');
  const [buscado, setBuscado] = useState('');
  useEffect(() => {
    const espera = setTimeout(() => {
      setBuscado(busqueda);
    }, 250);
    return () => {
      clearTimeout(espera);
    };
  }, [busqueda]);
  const eventos = useEventosParaTramite(buscado, tiposEvento, hoyEnLima());
  const opciones: OpcionBuscable[] = (eventos.data?.eventos ?? []).map((e) => ({
    id: e.id,
    titulo: e.titulo,
    detalle: `${rangoFechas(e.fechaInicio, e.fechaFin)} · ${e.organizador}`,
  }));
  return (
    <SelectorBuscable
      id={id}
      valor={valor}
      opciones={opciones}
      busqueda={busqueda}
      cargando={eventos.isFetching}
      placeholder="Nombre del evento u organizador"
      vacio="No encontramos un evento así que siga en pie."
      invalido={invalido ?? false}
      describedBy={describedBy}
      permiteNinguno={permiteNinguno ?? false}
      onBuscar={setBusqueda}
      onElegir={onElegir}
    />
  );
}
