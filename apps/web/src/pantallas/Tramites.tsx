import { NOMBRES_ROL, type SolicitudResumen } from '@convoca/compartido';
import { ChevronRight, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useMisSolicitudes } from '../api/consultas';
import { BotonEnlace } from '../ui/Boton';
import { Cascada, ElementoCascada } from '../ui/Cascada';
import { Encabezado } from '../ui/Encabezado';
import { Cargando, EsqueletoFila } from '../ui/Esqueleto';
import { EstadoChip } from '../ui/EstadoChip';
import { MensajeError } from '../ui/MensajeError';
import { Vacio } from '../ui/Vacio';
import { haceCuanto } from '../utils/formato';

/** En que va: la frase que el estudiante necesita leer de un vistazo. */
function enQueVa(s: SolicitudResumen): string {
  switch (s.estado) {
    case 'BORRADOR':
      return s.miRol === 'SOLICITANTE' ? 'Todavía no la envías' : 'Tu compañero aún no la envía';
    case 'ENVIADA':
    case 'EN_REVISION':
      return s.pasoRol ? `La revisa ${NOMBRES_ROL[s.pasoRol]}` : 'En revisión';
    case 'OBSERVADA':
      return 'Tiene observaciones: corrígela y reenvíala';
    case 'APROBADA':
      return 'Aprobada por toda la cadena';
    case 'RECHAZADA':
      return 'No fue aprobada';
    case 'EN_CURSO':
      return 'La actividad está en curso';
    case 'CERRADA':
      return 'Cerrada';
  }
}

export function Tramites() {
  const consulta = useMisSolicitudes();
  const nuevo = (
    <BotonEnlace to="/tramites/nuevo" variante="principal" icono={Plus}>
      Nuevo trámite
    </BotonEnlace>
  );

  return (
    <>
      <Encabezado
        titulo="Mis trámites"
        bajada="Tus permisos y solicitudes, y en qué paso va cada uno."
        accion={nuevo}
      />
      {consulta.isPending ? (
        <Cargando etiqueta="Cargando tus trámites">
          <div className="flex flex-col gap-3">
            {[0, 1, 2].map((i) => (
              <EsqueletoFila key={i} />
            ))}
          </div>
        </Cargando>
      ) : consulta.isError ? (
        <MensajeError
          error={consulta.error}
          titulo="No pudimos cargar tus trámites"
          onReintentar={() => void consulta.refetch()}
        />
      ) : consulta.data.solicitudes.length === 0 ? (
        <Vacio ilustracion="carpeta" titulo="Todavía no tienes trámites" accion={nuevo}>
          Cuando pidas un permiso, aquí verás quién lo está revisando.
        </Vacio>
      ) : (
        <Cascada className="flex flex-col gap-3">
          {consulta.data.solicitudes.map((s) => (
            <ElementoCascada key={s.id}>
              <Link
                to={`/tramites/${s.id}`}
                className="group flex items-center gap-3 rounded-tarjeta border border-borde bg-superficie p-3 transition-[border-color] duration-150 hover:border-borde-fuerte sm:p-4"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="text-[12px] font-semibold tracking-wide text-texto-2 tabular-nums">
                    {s.codigo}
                  </p>
                  <h2 className="text-[17px]">
                    {s.tipo.nombre}
                    {s.evento && (
                      <span className="font-normal text-texto-2"> · {s.evento.titulo}</span>
                    )}
                  </h2>
                  <p className="text-[14px] text-texto-2">{enQueVa(s)}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <EstadoChip estado={s.estado} />
                    <span className="text-[13px] text-texto-2">
                      Actualizada {haceCuanto(s.actualizadaEn)}
                    </span>
                  </div>
                </div>
                <ChevronRight
                  aria-hidden
                  className="size-5 shrink-0 text-texto-3 group-hover:text-texto"
                />
              </Link>
            </ElementoCascada>
          ))}
        </Cascada>
      )}
    </>
  );
}
