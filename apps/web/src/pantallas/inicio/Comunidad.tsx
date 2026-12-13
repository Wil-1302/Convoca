import type { TableroComunidad as Datos } from '@convoca/compartido';
import { Plus } from 'lucide-react';
import { BotonEnlace } from '../../ui/Boton';
import { Aparece } from '../../ui/mando/Aparece';
import { Barras } from '../../ui/mando/Barras';
import { DatoPrincipal } from '../../ui/mando/DatoPrincipal';
import { Pieza } from '../../ui/mando/Pieza';
import { PiezaRanking } from '../../ui/mando/Ranking';
import { Vacio } from '../../ui/Vacio';
import { mesCorto } from '../../utils/formato';
import { AvisoSinPeriodo, PiezaCierres, Rejilla } from './comunes';

/** Para quien no firma ni pide (p. ej. promotoria): la temporada de la escuela. */
export function TableroComunidad({ datos }: { datos: Datos }) {
  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      {!datos.semestre && <AvisoSinPeriodo puedeCargar={false} />}
      <Aparece>
        <DatoPrincipal
          etiqueta={`Temporada · ${datos.semestre?.codigo ?? 'sin periodo'}`}
          valor={datos.eventosSemestre}
          unidad={datos.eventosSemestre === 1 ? 'evento verificado' : 'eventos verificados'}
          frase="Convocatorias de este semestre que ya están en la cartelera."
          lateral={
            <BotonEnlace to="/eventos/nuevo" variante="principal" icono={Plus}>
              Publicar un evento
            </BotonEnlace>
          }
        />
      </Aparece>
      <Rejilla>
        <Aparece orden={1}>
          <PiezaCierres cierres={datos.cierres} />
        </Aparece>
        <Aparece orden={2}>
          <Pieza id="pieza-meses" etiqueta="Eventos por mes">
            {datos.eventosSemestre === 0 ? (
              <Vacio
                ilustracion="calendario"
                titulo="Sin eventos este semestre"
                className="border-borde py-6"
              >
                Los eventos verificados aparecerán aquí, mes a mes.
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
        <Aparece className="md:col-span-2">
          <PiezaRanking ranking={datos.ranking} ancha />
        </Aparece>
      </Rejilla>
    </div>
  );
}
