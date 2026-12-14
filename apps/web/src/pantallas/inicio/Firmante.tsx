import { diasDeEspera, type TableroFirmante as Datos } from '@convoca/compartido';
import { ChevronRight, Inbox } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BotonEnlace } from '../../ui/Boton';
import { Aparece } from '../../ui/mando/Aparece';
import { Barras } from '../../ui/mando/Barras';
import { CifraMenor, DatoPrincipal } from '../../ui/mando/DatoPrincipal';
import { Pieza } from '../../ui/mando/Pieza';
import { PiezaRanking } from '../../ui/mando/Ranking';
import { Semaforo } from '../../ui/mando/Semaforo';
import { Vacio } from '../../ui/Vacio';
import { diasEnTexto, duracionHoras, plural } from '../../utils/formato';
import { Rejilla } from './comunes';

const fDia = new Intl.DateTimeFormat('es-PE', { weekday: 'short', timeZone: 'America/Lima' });
const diaSemana = (dia: string): string =>
  fDia.format(new Date(`${dia}T12:00:00-05:00`)).replace('.', '');

/** La mesa de quien firma: que espera su firma, que tan rapido responde, que resolvio. */
export function TableroFirmante({ datos }: { datos: Datos }) {
  const vencidas = datos.pendientes.filter((p) => p.semaforo === 'rojo').length;
  const resueltas = datos.semana.reduce(
    (suma, d) => suma + d.aprobadas + d.observadas + d.rechazadas,
    0,
  );
  const aprobadas = datos.semana.reduce((suma, d) => suma + d.aprobadas, 0);

  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      <Aparece>
        <DatoPrincipal
          etiqueta="Esperan tu firma"
          valor={datos.pendientes.length}
          unidad={datos.pendientes.length === 1 ? 'solicitud' : 'solicitudes'}
          frase={
            datos.pendientes.length === 0
              ? 'Estás al día: nada espera tu decisión.'
              : vencidas > 0
                ? `${plural(vencidas, 'lleva', 'llevan')} 6 días hábiles o más. Empieza por las rojas.`
                : 'Todas dentro de plazo.'
          }
          lateral={
            <>
              <CifraMenor etiqueta="resueltas en 7 días">{resueltas}</CifraMenor>
              <BotonEnlace to="/bandeja" variante="principal" icono={Inbox}>
                Ir a la bandeja
              </BotonEnlace>
            </>
          }
        />
      </Aparece>

      <Rejilla>
        <Aparece orden={1} className="md:row-span-2">
          <Pieza
            id="pieza-pendientes"
            etiqueta="Por días hábiles de espera"
            enlace={{ a: '/bandeja', texto: 'Ver la bandeja' }}
            frase="De lunes a viernes. Verde: hasta 2 · ámbar: de 3 a 5 · rojo: 6 o más."
          >
            {datos.pendientes.length === 0 ? (
              <Vacio
                ilustracion="bandeja"
                titulo="Nada espera tu firma"
                className="border-borde py-6"
              >
                Cuando una solicitud llegue a tu paso, aparecerá aquí con su semáforo.
              </Vacio>
            ) : (
              <ul className="flex flex-col divide-y divide-borde">
                {datos.pendientes.slice(0, 7).map((p) => (
                  <li key={p.id}>
                    <Link
                      to={`/bandeja/${p.id}`}
                      className="group flex min-h-14 items-center gap-3 py-2"
                    >
                      <Semaforo luz={p.semaforo} />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-[14px] font-medium">{p.solicitante}</span>
                        <span className="truncate text-[12px] text-texto-2">{p.tipo}</span>
                      </span>
                      <span className="flex flex-col items-end">
                        <span className="font-cifra text-[13px] tabular-nums">
                          {diasEnTexto(diasDeEspera(new Date(p.esperaDesde), new Date()))}
                        </span>
                        <span className="font-cifra text-[11px] text-texto-3">{p.codigo}</span>
                      </span>
                      <ChevronRight
                        aria-hidden
                        className="size-4 shrink-0 text-texto-3 group-hover:text-texto"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Pieza>
        </Aparece>
        <Aparece orden={2}>
          <Pieza
            id="pieza-respuesta"
            etiqueta="Tu tiempo de respuesta"
            frase={
              datos.respuestaHoras === null
                ? 'Aún no decides nada en los últimos 90 días.'
                : `Promedio desde que una solicitud llega a tu paso, en ${plural(datos.decisiones90, 'decisión', 'decisiones')} de los últimos 90 días.`
            }
          >
            <p className="font-cifra text-[40px] leading-none font-semibold tabular-nums">
              {datos.respuestaHoras === null ? '—' : duracionHoras(datos.respuestaHoras)}
            </p>
          </Pieza>
        </Aparece>
        <Aparece orden={3}>
          <Pieza
            id="pieza-semana"
            etiqueta="Esta semana"
            frase={
              resueltas === 0
                ? 'Sin decisiones en los últimos 7 días.'
                : `${plural(aprobadas, 'aprobada', 'aprobadas')} de ${resueltas} resueltas.`
            }
          >
            <Barras
              titulo="Decisiones por día en los últimos 7 días"
              datos={datos.semana.map((d, i) => ({
                clave: d.dia,
                etiqueta: diaSemana(d.dia),
                valor: d.aprobadas + d.observadas + d.rechazadas,
                resaltada: i === datos.semana.length - 1,
              }))}
            />
          </Pieza>
        </Aparece>
        <Aparece className="md:col-span-2">
          <PiezaRanking ranking={datos.ranking} ancha />
        </Aparece>
      </Rejilla>
    </div>
  );
}
