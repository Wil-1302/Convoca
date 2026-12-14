import { NOMBRES_ROL, type SolicitudResumen } from '@convoca/compartido';
import { Plus } from 'lucide-react';
import { useMisSolicitudes } from '../api/consultas';
import { BotonEnlace } from '../ui/Boton';
import { Cascada, ElementoCascada } from '../ui/Cascada';
import { Encabezado } from '../ui/Encabezado';
import { Cargando, EsqueletoFila } from '../ui/Esqueleto';
import { FilaTramite } from '../ui/FilaTramite';
import { MensajeError } from '../ui/MensajeError';
import { Vacio } from '../ui/Vacio';

/** En que va: la frase que el estudiante necesita leer de un vistazo. */
function enQueVa(s: SolicitudResumen): string {
  switch (s.estado) {
    case 'BORRADOR':
      return s.miRol === 'SOLICITANTE' ? 'Todavía no la envías' : 'Tu compañero aún no la envía';
    case 'ENVIADA':
    case 'EN_REVISION':
      return s.pasoRol
        ? `La revisa ${NOMBRES_ROL[s.pasoRol]} · paso ${s.pasoActual ?? '?'} de ${s.pasos.length}`
        : 'En revisión';
    case 'OBSERVADA':
      return s.miRol === 'SOLICITANTE'
        ? 'Tiene observaciones: corrígela y reenvíala'
        : 'Tiene observaciones: tu compañero la está corrigiendo';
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

const TERMINADOS: readonly SolicitudResumen['estado'][] = ['APROBADA', 'RECHAZADA', 'CERRADA'];

/** Un grupo de la lista, con su titulo y cuantos tiene. */
function Grupo({
  titulo,
  solicitudes,
  resaltadas = false,
}: {
  titulo: string;
  solicitudes: SolicitudResumen[];
  resaltadas?: boolean;
}) {
  if (solicitudes.length === 0) return null;
  return (
    <section aria-label={titulo} className="flex flex-col gap-3">
      <h2 className="flex items-baseline gap-2 font-cifra text-[12px] tracking-[0.08em] text-texto-2 uppercase">
        {titulo}
        <span className="text-texto-3">{solicitudes.length}</span>
      </h2>
      <Cascada className="flex flex-col gap-3">
        {solicitudes.map((s) => (
          <ElementoCascada key={s.id}>
            <FilaTramite solicitud={s} enQueVa={enQueVa(s)} resaltada={resaltadas} />
          </ElementoCascada>
        ))}
      </Cascada>
    </section>
  );
}

/**
 * Mis tramites. Lo que depende del estudiante (una OBSERVADA) va primero y resaltado; despues
 * los activos y abajo los terminados. Cada uno con su EstadoChip, en que paso va y la cadena
 * en miniatura.
 */
export function Tramites() {
  const consulta = useMisSolicitudes();
  const nuevo = (
    <BotonEnlace to="/tramites/nuevo" variante="principal" icono={Plus}>
      Nuevo trámite
    </BotonEnlace>
  );

  const todas = consulta.data?.solicitudes ?? [];
  const observadas = todas.filter((s) => s.estado === 'OBSERVADA' && s.miRol === 'SOLICITANTE');
  const terminadas = todas.filter((s) => TERMINADOS.includes(s.estado));
  const activas = todas.filter((s) => !observadas.includes(s) && !terminadas.includes(s));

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
      ) : todas.length === 0 ? (
        <Vacio ilustracion="tramites" titulo="Todavía no tienes trámites" accion={nuevo}>
          Cuando inicies un trámite, aquí verás quién lo está revisando.
        </Vacio>
      ) : (
        <div className="flex flex-col gap-8">
          <Grupo titulo="Te toca corregir" solicitudes={observadas} resaltadas />
          <Grupo titulo="Activos" solicitudes={activas} />
          <Grupo titulo="Terminados" solicitudes={terminadas} />
        </div>
      )}
    </>
  );
}
