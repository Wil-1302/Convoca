import { NOMBRES_ROL, type TableroDireccion as Datos } from '@convoca/compartido';
import { Inbox } from 'lucide-react';
import { BotonEnlace } from '../../ui/Boton';
import { Anillo } from '../../ui/mando/Anillo';
import { Aparece } from '../../ui/mando/Aparece';
import { BarraH } from '../../ui/mando/BarraH';
import { Barras } from '../../ui/mando/Barras';
import { CifraMenor, DatoPrincipal } from '../../ui/mando/DatoPrincipal';
import { Pieza } from '../../ui/mando/Pieza';
import { PiezaRanking } from '../../ui/mando/Ranking';
import { Vacio } from '../../ui/Vacio';
import { enSoles, mesCorto, plural, porcentaje } from '../../utils/formato';
import { AvisoSinPeriodo, Rejilla } from './comunes';

/** Quien espera en cada atasco: el estudiante cuando la solicitud esta observada. */
const quien = (rol: keyof typeof NOMBRES_ROL): string =>
  rol === 'ESTUDIANTE' ? 'Estudiante (corrigiendo)' : NOMBRES_ROL[rol];

/** Como va la escuela: participacion, eventos, atascos de la cadena y apoyo economico. */
export function TableroDireccion({ datos, firma }: { datos: Datos; firma: boolean }) {
  const abiertas = datos.atascos.reduce((suma, a) => suma + a.pendientes, 0);
  const peor = Math.max(1, ...datos.atascos.map((a) => a.diasPromedio));
  const aprobado = Number(datos.apoyo.aprobado);
  const presupuesto = datos.apoyo.presupuesto === null ? null : Number(datos.apoyo.presupuesto);
  const eventos = datos.eventosPorMes.reduce((suma, m) => suma + m.eventos, 0);

  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      {!datos.semestre && <AvisoSinPeriodo puedeCargar />}
      <Aparece>
        <DatoPrincipal
          etiqueta={`Participación · ${datos.semestre?.codigo ?? 'sin periodo'}`}
          valor={datos.participantes}
          unidad={`de ${datos.estudiantes} estudiantes`}
          frase={
            datos.participantes === 0
              ? 'Ningún estudiante fue todavía a un evento con permiso este semestre.'
              : `El ${porcentaje(datos.participantes, datos.estudiantes)} de la escuela fue a al menos un evento con permiso aprobado.`
          }
          lateral={
            <>
              <CifraMenor etiqueta="solicitudes abiertas">{abiertas}</CifraMenor>
              {firma && (
                <BotonEnlace to="/bandeja" variante="principal" icono={Inbox}>
                  Ir a la bandeja
                </BotonEnlace>
              )}
            </>
          }
        />
      </Aparece>

      <Rejilla>
        <Aparece orden={1}>
          <Pieza
            id="pieza-ciclos"
            etiqueta="Participación por ciclo"
            frase="Qué parte de cada ciclo fue a un evento este semestre (entre paréntesis, cuántos estudiantes tiene)."
          >
            {datos.porCiclo.length === 0 ? (
              <Vacio
                ilustracion="personas"
                titulo="Sin estudiantes con ciclo"
                className="border-borde py-6"
              >
                Cuando los estudiantes tengan su ciclo registrado, verás cómo participa cada uno.
              </Vacio>
            ) : (
              <Barras
                titulo="Participación por ciclo"
                datos={datos.porCiclo.map((c) => ({
                  clave: String(c.ciclo),
                  // Con cuantos estudiantes: un 100 % de un ciclo de 1 no es lo mismo.
                  etiqueta: `${c.ciclo}.º (${c.estudiantes})`,
                  valor: c.estudiantes === 0 ? 0 : c.participantes / c.estudiantes,
                  texto: porcentaje(c.participantes, c.estudiantes),
                }))}
              />
            )}
          </Pieza>
        </Aparece>
        <Aparece orden={2}>
          <Pieza
            id="pieza-meses"
            etiqueta="Eventos por mes"
            frase={`${plural(eventos, 'evento verificado', 'eventos verificados')} en el semestre.`}
            enlace={{ a: '/cartelera', texto: 'Ver la cartelera' }}
          >
            {eventos === 0 ? (
              <Vacio
                ilustracion="calendario"
                titulo="Sin eventos este semestre"
                className="border-borde py-6"
              >
                Los eventos que verifiques aparecerán aquí, mes a mes.
              </Vacio>
            ) : (
              <Barras
                titulo="Eventos verificados por mes"
                datos={datos.eventosPorMes.map((m) => ({
                  clave: m.mes,
                  etiqueta: mesCorto(m.mes),
                  valor: m.eventos,
                }))}
              />
            )}
          </Pieza>
        </Aparece>
        <Aparece orden={1}>
          <Pieza
            id="pieza-atascos"
            etiqueta="Dónde se atascan"
            frase="Solicitudes abiertas según quién debe actuar, y cuántos días llevan esperando en promedio."
          >
            {datos.atascos.length === 0 ? (
              <Vacio ilustracion="fluye" titulo="Nada atascado" className="border-borde py-6">
                No hay trámites esperando en ningún paso de la cadena.
              </Vacio>
            ) : (
              <ul className="flex flex-col gap-3">
                {datos.atascos.map((a) => (
                  <li key={a.rol} className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-3 text-[14px]">
                      <span>{quien(a.rol)}</span>
                      <span className="font-cifra text-[13px] tabular-nums">
                        <span className="text-texto-2">
                          {plural(a.pendientes, 'abierta', 'abiertas')} ·{' '}
                        </span>
                        {a.diasPromedio.toLocaleString('es-PE')} d
                      </span>
                    </div>
                    <BarraH fraccion={a.diasPromedio / peor} resaltada={a.diasPromedio === peor} />
                  </li>
                ))}
              </ul>
            )}
          </Pieza>
        </Aparece>
        <Aparece orden={2}>
          <Pieza
            id="pieza-apoyo"
            etiqueta="Apoyo económico aprobado"
            frase={
              presupuesto === null
                ? 'Lo que aprobó la última firma de cada apoyo. Aún no se carga el presupuesto de este semestre.'
                : `Lo que aprobó la última firma de cada apoyo: ${porcentaje(aprobado, presupuesto)} del presupuesto de ${enSoles(presupuesto)}.`
            }
          >
            <div className="flex h-full flex-wrap items-center gap-5">
              <Anillo fraccion={presupuesto ? aprobado / presupuesto : 0}>
                <span className="font-cifra text-[15px] font-semibold tabular-nums">
                  {presupuesto ? porcentaje(aprobado, presupuesto) : '—'}
                </span>
              </Anillo>
              <div className="flex flex-col gap-1">
                <span className="font-cifra text-[30px] leading-none font-semibold tabular-nums">
                  {enSoles(aprobado)}
                </span>
                <span className="text-[13px] text-texto-2">
                  en{' '}
                  {plural(datos.apoyo.solicitudes, 'solicitud aprobada', 'solicitudes aprobadas')}
                </span>
              </div>
            </div>
          </Pieza>
        </Aparece>
        <Aparece className="md:col-span-2">
          <PiezaRanking ranking={datos.ranking} ancha />
        </Aparece>
      </Rejilla>
    </div>
  );
}
