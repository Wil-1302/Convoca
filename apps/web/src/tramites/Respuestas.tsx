import type { DetalleSolicitud } from '@convoca/compartido';
import { FileText } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { solicitudes } from '../api/endpoints';
import { mensajeDeError } from '../utils/errores';
import { fechaCorta, nombre, precio } from '../utils/formato';

function Fila({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:gap-4">
      <dt className="text-[14px] text-tinta/70 sm:w-56 sm:shrink-0">{etiqueta}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

/** Un adjunto: se baja con la sesion (fetch con token) y se abre en otra pestana. */
function Adjunto({
  solicitudId,
  documentoId,
  nombreArchivo,
}: {
  solicitudId: number;
  documentoId: number;
  nombreArchivo: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [abriendo, setAbriendo] = useState(false);
  return (
    <span className="flex flex-col">
      <button
        type="button"
        disabled={abriendo}
        onClick={() => {
          setAbriendo(true);
          setError(null);
          // La pestana se abre en el clic (si no, el navegador la bloquea) y luego se llena.
          const ventana = window.open('', '_blank');
          solicitudes
            .descargarAdjunto(solicitudId, documentoId)
            .then((blob) => {
              const url = URL.createObjectURL(blob);
              if (ventana) ventana.location.href = url;
              else window.location.href = url;
              setTimeout(() => {
                URL.revokeObjectURL(url);
              }, 60_000);
            })
            .catch((e: unknown) => {
              ventana?.close();
              setError(mensajeDeError(e));
            })
            .finally(() => {
              setAbriendo(false);
            });
        }}
        className="inline-flex min-h-11 w-fit items-center gap-2 font-medium text-apoyo underline-offset-4 hover:underline"
      >
        <FileText aria-hidden className="size-4" />
        {abriendo ? 'Abriendo…' : nombreArchivo}
      </button>
      {error && <span className="text-[13px] text-rechazado">{error}</span>}
    </span>
  );
}

/** Las respuestas de una solicitud, para leer (bandeja, o la solicitud ya enviada). */
export function Respuestas({ detalle }: { detalle: DetalleSolicitud }) {
  return (
    <dl className="flex flex-col divide-y divide-tinta/8">
      {detalle.evento && <Fila etiqueta="Evento">{detalle.evento.titulo}</Fila>}
      {detalle.docenteResponsable && (
        <Fila etiqueta="Docente responsable">{nombre(detalle.docenteResponsable)}</Fila>
      )}
      {detalle.fechaSalida && detalle.fechaRetorno && (
        <Fila etiqueta="No asiste">
          <span className="tabular-nums">
            del {fechaCorta(detalle.fechaSalida)} al {fechaCorta(detalle.fechaRetorno)}
          </span>
        </Fila>
      )}
      {detalle.montoSolicitado && (
        <Fila etiqueta="Monto solicitado">
          <span className="tabular-nums">{precio(detalle.montoSolicitado, 'PEN')}</span>
        </Fila>
      )}
      {detalle.tipo.esquemaCampos.map((campo) => {
        const valor = detalle.datos[campo.clave];
        let texto: ReactNode = <span className="text-tinta/70">Sin responder</span>;
        if (campo.tipo === 'archivo' && typeof valor === 'number') {
          const documento = detalle.documentos.find((d) => d.id === valor);
          texto = (
            <Adjunto
              solicitudId={detalle.id}
              documentoId={valor}
              nombreArchivo={documento?.nombreArchivo ?? 'Ver archivo'}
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
        } else if (!campo.obligatorio) {
          return null;
        }
        return (
          <Fila key={campo.clave} etiqueta={campo.etiqueta}>
            {texto}
          </Fila>
        );
      })}
    </dl>
  );
}
