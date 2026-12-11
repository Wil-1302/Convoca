import { NOMBRES_ROL, type EstadoMiniPaso, type MiniPaso } from '@convoca/compartido';
import { cx } from '../cx';

const PUNTO: Record<EstadoMiniPaso, { clase: string; texto: string }> = {
  firmado: { clase: 'bg-aprobado border-aprobado', texto: 'firmó' },
  omitido: { clase: 'bg-texto/25 border-borde-fuerte', texto: 'omitido' },
  // El paso actual esta vivo: es lo unico que brilla en la mini linea.
  actual: { clase: 'bg-vivo border-vivo latido-vivo', texto: 'revisando ahora' },
  observado: { clase: 'bg-observado border-observado', texto: 'observó' },
  rechazado: { clase: 'bg-rechazado border-rechazado', texto: 'rechazó' },
  pendiente: { clase: 'bg-transparent border-borde-fuerte', texto: 'pendiente' },
};

/**
 * LineaTramite en miniatura y en horizontal: un punto por paso de la cadena, unidos por
 * una linea. El estado de cada paso va en texto para lectores de pantalla y en el title.
 */
export function MiniLinea({ pasos }: { pasos: MiniPaso[] }) {
  return (
    <ol className="flex items-center" aria-label="Pasos de la cadena">
      {pasos.map((p, i) => {
        const { clase, texto } = PUNTO[p.estado];
        const descripcion = `${NOMBRES_ROL[p.rol]}: ${texto}`;
        return (
          <li key={p.orden} className="flex items-center" title={descripcion}>
            {i > 0 && (
              <span
                aria-hidden
                className={cx(
                  'h-px w-6 sm:w-8',
                  p.estado === 'pendiente' ? 'bg-texto/20' : 'bg-texto/45',
                )}
              />
            )}
            <span aria-hidden className={cx('block size-3 rounded-full border-2', clase)} />
            <span className="sr-only">{descripcion}</span>
          </li>
        );
      })}
    </ol>
  );
}
