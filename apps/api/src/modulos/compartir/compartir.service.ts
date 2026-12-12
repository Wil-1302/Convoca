import { NOMBRES_TIPO_EVENTO, PORTADA } from '@convoca/compartido';
import { htmlVistaPrevia } from '../../dominio/vista-previa.js';
import { prisma } from '../../lib/prisma.js';
import { lugarDe, portadaDe } from '../eventos/eventos.service.js';
import { IMAGEN_GENERICA } from './compartir.schema.js';

/**
 * Lo que ven los bots de vista previa al pegar /eventos/:id (nginx les manda aqui; ver
 * infra/nginx). Solo de eventos VERIFICADOS: de cualquier otro, ni el titulo (404, igual que
 * uno que no existe).
 */
export async function vistaPreviaEvento(
  id: number,
  origen: string,
): Promise<{ estado: 200 | 404; html: string }> {
  const evento = await prisma.evento.findUnique({
    where: { id },
    select: {
      id: true,
      titulo: true,
      tipo: true,
      modalidad: true,
      sede: true,
      ciudad: true,
      pais: true,
      fechaInicio: true,
      inscripcionCierra: true,
      estado: true,
      portadaClave: true,
      aficheUrl: true,
    },
  });
  if (evento?.estado !== 'VERIFICADO') {
    return {
      estado: 404,
      html: '<!doctype html><title>Convoca</title><p>Evento no encontrado</p>\n',
    };
  }
  const portada = portadaDe(evento);
  const imagen =
    portada?.forma === 'ancha'
      ? { url: `${origen}${portada.url}`, ancho: PORTADA.ancho, alto: PORTADA.alto }
      : portada
        ? { url: portada.url }
        : {
            url: `${origen}${IMAGEN_GENERICA.ruta}`,
            ancho: IMAGEN_GENERICA.ancho,
            alto: IMAGEN_GENERICA.alto,
          };
  const html = htmlVistaPrevia(
    {
      titulo: evento.titulo,
      resumen: [NOMBRES_TIPO_EVENTO[evento.tipo], lugarDe(evento) ?? 'Sede por confirmar'].join(
        ' · ',
      ),
      inscripcionCierra: evento.inscripcionCierra,
      fechaInicio: evento.fechaInicio,
      url: `${origen}/eventos/${evento.id}`,
      imagen,
    },
    new Date(),
  );
  return { estado: 200, html };
}
