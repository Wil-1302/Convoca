import type { DetalleSolicitud } from '@convoca/compartido';
import { ExternalLink, FileText } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { solicitudes } from '../api/endpoints';
import { MarcaPorCorregir } from '../ui/Campos';
import { cx } from '../ui/cx';
import { Dialogo } from '../ui/Dialogo';
import { Bloque, Cargando } from '../ui/Esqueleto';
import { mensajeDeError } from '../utils/errores';
import { fechaCorta, nombre, precio } from '../utils/formato';

function Fila({
  etiqueta,
  observado = false,
  children,
}: {
  etiqueta: string;
  observado?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      data-observado={observado || undefined}
      className={cx(
        'flex flex-col gap-0.5 py-2.5 sm:flex-row sm:gap-4',
        observado && '-mx-2 rounded-control border border-observado/45 bg-observado/6 px-2',
      )}
    >
      <dt className="flex flex-col items-start gap-1 text-[14px] text-texto-2 sm:w-56 sm:shrink-0">
        {etiqueta}
        {observado && <MarcaPorCorregir />}
      </dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

/**
 * Un adjunto: se baja con la sesion (fetch con token) y se ve en una ventana sin salir de la
 * solicitud (imagen o PDF), con la opcion de abrirlo en otra pestana.
 */
function Adjunto({
  solicitudId,
  documentoId,
  nombreArchivo,
  tipoMime,
}: {
  solicitudId: number;
  documentoId: number;
  nombreArchivo: string;
  tipoMime: string | null;
}) {
  const [abierto, setAbierto] = useState(false);
  const [vista, setVista] = useState<{ url: string; pdf: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!abierto || vista) return;
    let vigente = true;
    solicitudes
      .descargarAdjunto(solicitudId, documentoId)
      .then((blob) => {
        if (!vigente) return;
        const pdf = (tipoMime ?? blob.type) === 'application/pdf';
        setVista({ url: URL.createObjectURL(blob), pdf });
      })
      .catch((e: unknown) => {
        if (vigente) setError(mensajeDeError(e));
      });
    return () => {
      vigente = false;
    };
  }, [abierto, vista, solicitudId, documentoId, tipoMime]);

  // La URL del archivo vive mientras la pantalla este abierta.
  useEffect(
    () => () => {
      if (vista) URL.revokeObjectURL(vista.url);
    },
    [vista],
  );

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setAbierto(true);
        }}
        className="inline-flex min-h-11 w-fit items-center gap-2 font-medium text-apoyo underline-offset-4 hover:underline"
      >
        <FileText aria-hidden className="size-4" />
        {nombreArchivo}
      </button>
      <Dialogo
        abierto={abierto}
        titulo={nombreArchivo}
        ancho="xl"
        onCerrar={() => {
          setAbierto(false);
        }}
      >
        {error ? (
          <p className="text-[14px] text-rechazado">{error}</p>
        ) : !vista ? (
          <Cargando etiqueta="Cargando el archivo">
            <Bloque className="h-[60dvh] w-full" />
          </Cargando>
        ) : (
          <div className="flex flex-col gap-3">
            {vista.pdf ? (
              <iframe
                src={vista.url}
                title={nombreArchivo}
                className="h-[65dvh] w-full rounded-control border border-borde bg-white"
              />
            ) : (
              <img
                src={vista.url}
                alt={nombreArchivo}
                className="max-h-[65dvh] w-full rounded-control border border-borde object-contain"
              />
            )}
            <a
              href={vista.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 w-fit items-center gap-2 text-[14px] font-medium text-apoyo underline-offset-4 hover:underline"
            >
              <ExternalLink aria-hidden className="size-4" />
              Abrir en otra pestaña
            </a>
          </div>
        )}
      </Dialogo>
    </>
  );
}

/**
 * Las respuestas de una solicitud, para leer (bandeja, o la solicitud ya enviada).
 * - `observados`: claves que marco quien observo; esas filas van resaltadas.
 * - `paso`: solo las de ese paso del formulario (datos o documentos); sin el, todas.
 */
export function Respuestas({
  detalle,
  observados = [],
  paso,
}: {
  detalle: DetalleSolicitud;
  observados?: string[];
  paso?: 'datos' | 'documentos';
}) {
  const marcado = (clave: string) => observados.includes(clave);
  const datos = paso !== 'documentos';
  const campos = detalle.tipo.esquemaCampos.filter((c) =>
    paso === undefined ? true : (c.tipo === 'archivo') === (paso === 'documentos'),
  );
  return (
    <dl className="flex flex-col divide-y divide-borde">
      {datos && detalle.evento && (
        <Fila etiqueta="Evento" observado={marcado('eventoId')}>
          {detalle.evento.titulo}
        </Fila>
      )}
      {datos && detalle.docenteResponsable && (
        <Fila etiqueta="Docente responsable" observado={marcado('docenteResponsableId')}>
          {nombre(detalle.docenteResponsable)}
        </Fila>
      )}
      {datos && detalle.fechaSalida && detalle.fechaRetorno && (
        <Fila etiqueta="No asiste" observado={marcado('fechaSalida') || marcado('fechaRetorno')}>
          <span className="tabular-nums">
            del {fechaCorta(detalle.fechaSalida)} al {fechaCorta(detalle.fechaRetorno)}
          </span>
        </Fila>
      )}
      {datos && detalle.montoSolicitado && (
        <Fila etiqueta="Monto solicitado" observado={marcado('montoSolicitado')}>
          <span className="tabular-nums">{precio(detalle.montoSolicitado, 'PEN')}</span>
        </Fila>
      )}
      {datos && detalle.montoAprobado && (
        <Fila etiqueta="Monto aprobado">
          <span className="font-cifra font-semibold text-aprobado tabular-nums">
            {precio(detalle.montoAprobado, 'PEN')}
          </span>
        </Fila>
      )}
      {campos.map((campo) => {
        const valor = detalle.datos[campo.clave];
        let texto: ReactNode = <span className="text-texto-2">Sin responder</span>;
        if (campo.tipo === 'archivo' && typeof valor === 'number') {
          const documento = detalle.documentos.find((d) => d.id === valor);
          texto = (
            <Adjunto
              solicitudId={detalle.id}
              documentoId={valor}
              nombreArchivo={documento?.nombreArchivo ?? 'Ver archivo'}
              tipoMime={documento?.tipoMime ?? null}
            />
          );
        } else if (campo.tipo === 'booleano' && typeof valor === 'boolean') {
          texto = valor ? 'Sí' : 'No';
        } else if (campo.tipo === 'seleccion' && typeof valor === 'string') {
          texto = campo.opciones?.find((o) => o.valor === valor)?.etiqueta ?? valor;
        } else if (campo.tipo === 'fecha' && typeof valor === 'string') {
          texto = <span className="tabular-nums">{fechaCorta(valor)}</span>;
        } else if (typeof valor === 'string' || typeof valor === 'number') {
          texto = <span className="whitespace-pre-line">{String(valor)}</span>;
        } else if (!campo.obligatorio && !marcado(campo.clave)) {
          return null;
        }
        return (
          <Fila key={campo.clave} etiqueta={campo.etiqueta} observado={marcado(campo.clave)}>
            {texto}
          </Fila>
        );
      })}
    </dl>
  );
}
