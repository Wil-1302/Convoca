import type { PrismaClient } from './bd.js';
import { guardarEvento } from './guardar.js';
import type { ClienteHttp } from './http.js';
import { hashContenido, normalizar } from './normalizar.js';
import type { EventoCrudo, Fuente } from './tipos.js';

/** Construye una fuente con el cliente HTTP y su `config` de fuentes_externas. */
export type FabricaFuente = (http: ClienteHttp, config: unknown) => Fuente;

export interface ResumenFuente {
  codigo: string;
  nombre: string;
  nuevos: number;
  actualizados: number;
  sinCambios: number;
  /** Incluidos en sinCambios: existian pero una persona los creo o edito. */
  editadosAMano: number;
  errores: number;
  /** Avisos encolados a inscritos por cambios de fecha en eventos VERIFICADOS. */
  avisados: number;
  /** La fuente entera fallo (red, formato, robots...). */
  fallo: string | null;
  /** Primeros errores de eventos sueltos, para el log. */
  detalles: string[];
}

export interface OpcionesCorrida {
  prisma: PrismaClient;
  http: ClienteHttp;
  fuentes: Record<string, FabricaFuente>;
  /** Correr solo esta fuente (--fuente=<codigo>). */
  soloCodigo?: string;
  dryRun?: boolean;
  log?: (mensaje: string) => void;
}

const mensajeDe = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** Si la fuente repite un ref (p. ej. en dos paginas), vale la ultima aparicion. */
function sinRepetidos(crudos: EventoCrudo[]): EventoCrudo[] {
  return [...new Map(crudos.map((c) => [c.ref, c])).values()];
}

/**
 * Corre las fuentes activas de fuentes_externas, una por una. Un error en un evento
 * cuenta como error y se sigue con el siguiente; un error en la fuente entera queda en
 * ultimoError y se sigue con la siguiente fuente. Nunca lanza por una fuente.
 */
export async function correr(opciones: OpcionesCorrida): Promise<ResumenFuente[]> {
  const { prisma, http, fuentes, soloCodigo, dryRun = false, log = () => undefined } = opciones;

  const filas = await prisma.fuenteExterna.findMany({
    where: { activa: true, ...(soloCodigo ? { codigo: soloCodigo } : {}) },
    orderBy: { codigo: 'asc' },
  });
  if (soloCodigo && filas.length === 0) {
    throw new Error(`La fuente "${soloCodigo}" no existe en fuentes_externas o no esta activa`);
  }

  const resumenes: ResumenFuente[] = [];
  for (const fila of filas) {
    const resumen: ResumenFuente = {
      codigo: fila.codigo,
      nombre: fila.nombre,
      nuevos: 0,
      actualizados: 0,
      sinCambios: 0,
      editadosAMano: 0,
      errores: 0,
      avisados: 0,
      fallo: null,
      detalles: [],
    };
    resumenes.push(resumen);

    try {
      const fabrica = fuentes[fila.codigo];
      if (!fabrica) throw new Error(`No hay implementacion en src/fuentes/${fila.codigo}.ts`);
      const crudos = sinRepetidos(await fabrica(http, fila.config).obtener());
      log(`[${fila.codigo}] ${crudos.length} eventos obtenidos`);

      for (const crudo of crudos) {
        try {
          const evento = normalizar(crudo, fila);
          const { resultado, avisados } = await guardarEvento(
            prisma,
            fila,
            evento,
            hashContenido(crudo),
            dryRun,
          );
          resumen.avisados += avisados;
          if (resultado === 'nuevo') resumen.nuevos += 1;
          else if (resultado === 'actualizado') resumen.actualizados += 1;
          else {
            resumen.sinCambios += 1;
            if (resultado === 'editado_a_mano') resumen.editadosAMano += 1;
          }
          if (dryRun && resultado !== 'sin_cambios') {
            log(`[${fila.codigo}] ${resultado}: ${evento.titulo}`);
          }
        } catch (error) {
          resumen.errores += 1;
          if (resumen.detalles.length < 5) resumen.detalles.push(mensajeDe(error));
        }
      }
    } catch (error) {
      resumen.fallo = mensajeDe(error);
      resumen.errores += 1;
      log(`[${fila.codigo}] fallo: ${resumen.fallo}`);
    }

    if (!dryRun) {
      await prisma.fuenteExterna.update({
        where: { id: fila.id },
        data: { ultimaCorrida: new Date(), ultimoError: resumen.fallo },
      });
    }
  }
  return resumenes;
}
