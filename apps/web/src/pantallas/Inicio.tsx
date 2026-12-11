import { tableroDe, type Tablero } from '@convoca/compartido';
import type { ReactNode } from 'react';
import {
  useTableroComunidad,
  useTableroDireccion,
  useTableroEstudiante,
  useTableroFirmante,
} from '../api/consultas';
import { EnVivo } from '../ui/mando/EnVivo';
import { useSesion } from '../session/useSesion';
import { TableroComunidad } from './inicio/Comunidad';
import { EsqueletoTablero, ErrorTablero } from './inicio/comunes';
import { TableroDireccion } from './inicio/Direccion';
import { TableroEstudiante } from './inicio/Estudiante';
import { TableroFirmante } from './inicio/Firmante';

const TITULOS: Record<Tablero, { titulo: string; bajada: string }> = {
  estudiante: {
    titulo: 'Tu temporada',
    bajada: 'Cierres, tus trámites y lo que llevas del semestre.',
  },
  firmante: {
    titulo: 'Tu mesa de firmas',
    bajada: 'Lo que espera tu decisión y cómo vas respondiendo.',
  },
  direccion: {
    titulo: 'La escuela, en vivo',
    bajada: 'Participación, eventos y dónde se detienen los trámites.',
  },
  comunidad: {
    titulo: 'La temporada',
    bajada: 'Lo que se viene en la cartelera y cómo participa cada promoción.',
  },
};

/**
 * Inicio: el centro de mando de cada rol (ver la skill convoca-ui, "Centro de mando"). El
 * fondo, la reticula y el paralaje los pone el Marco.
 */
export function Inicio() {
  const { usuario, tieneRol } = useSesion();
  const tablero = tableroDe(usuario?.roles.map((r) => r.rol) ?? []);

  const estudiante = useTableroEstudiante(tablero === 'estudiante');
  const firmante = useTableroFirmante(tablero === 'firmante');
  const direccion = useTableroDireccion(tablero === 'direccion');
  const comunidad = useTableroComunidad(tablero === 'comunidad');
  const consulta = { estudiante, firmante, direccion, comunidad }[tablero];

  let contenido: ReactNode;
  if (consulta.isPending) contenido = <EsqueletoTablero />;
  else if (consulta.isError)
    contenido = <ErrorTablero error={consulta.error} reintentar={() => void consulta.refetch()} />;
  else if (tablero === 'estudiante' && estudiante.data)
    contenido = <TableroEstudiante datos={estudiante.data} />;
  else if (tablero === 'firmante' && firmante.data)
    contenido = <TableroFirmante datos={firmante.data} />;
  else if (tablero === 'direccion' && direccion.data)
    contenido = <TableroDireccion datos={direccion.data} firma={tieneRol('DIRECTOR', 'DECANO')} />;
  else if (comunidad.data) contenido = <TableroComunidad datos={comunidad.data} />;

  const { titulo, bajada } = TITULOS[tablero];
  return (
    <div>
      <header className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <p className="font-cifra text-[12px] tracking-[0.08em] text-texto-2 uppercase">
            Centro de mando
            {usuario && <span className="text-texto-3"> · {usuario.nombres.split(' ')[0]}</span>}
          </p>
          <h1 className="text-[28px] sm:text-[34px]">{titulo}</h1>
          <p className="text-texto-2">{bajada}</p>
        </div>
        {consulta.isSuccess && <EnVivo actualizado={consulta.dataUpdatedAt} />}
      </header>
      {contenido}
    </div>
  );
}
