/**
 * La pagina minima que leen los bots de vista previa (WhatsApp, Telegram, Facebook...) al
 * pegar el enlace de un evento: solo etiquetas Open Graph. La web es una SPA, asi que nginx
 * les entrega esto en lugar de index.html; a las personas les sigue dando la app. Puro.
 */

export interface DatosVistaPrevia {
  titulo: string;
  /** "Hackatón · En línea" */
  resumen: string;
  inscripcionCierra: Date | null;
  fechaInicio: Date;
  /** Absoluta. */
  url: string;
  /** Absoluta; la imagen del evento o la generica de Convoca. Sin medidas si no se saben. */
  imagen: { url: string; ancho?: number; alto?: number };
}

const escaparHtml = (texto: string): string =>
  texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const diaYHora = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

/** "Inscripciones hasta el lunes, 7 de diciembre" o, sin cierre, cuando empieza. */
export function lineaDeCierre(
  datos: Pick<DatosVistaPrevia, 'inscripcionCierra' | 'fechaInicio'>,
  ahora: Date,
): string {
  if (datos.inscripcionCierra && datos.inscripcionCierra > ahora) {
    return `Inscripciones hasta el ${diaYHora.format(datos.inscripcionCierra)}`;
  }
  if (datos.inscripcionCierra) return 'Inscripciones cerradas';
  return `Empieza el ${diaYHora.format(datos.fechaInicio)}`;
}

export function htmlVistaPrevia(datos: DatosVistaPrevia, ahora: Date): string {
  const descripcion = `${lineaDeCierre(datos, ahora)} · ${datos.resumen}`;
  const meta = (propiedad: string, valor: string) =>
    `<meta property="${propiedad}" content="${escaparHtml(valor)}">`;
  return [
    '<!doctype html>',
    '<html lang="es">',
    '<head>',
    '<meta charset="utf-8">',
    `<title>${escaparHtml(datos.titulo)} · Convoca</title>`,
    `<meta name="description" content="${escaparHtml(descripcion)}">`,
    meta('og:type', 'website'),
    meta('og:site_name', 'Convoca · EFPISC UNDAC'),
    meta('og:locale', 'es_PE'),
    meta('og:title', datos.titulo),
    meta('og:description', descripcion),
    meta('og:url', datos.url),
    meta('og:image', datos.imagen.url),
    ...(datos.imagen.ancho && datos.imagen.alto
      ? [
          meta('og:image:width', String(datos.imagen.ancho)),
          meta('og:image:height', String(datos.imagen.alto)),
        ]
      : []),
    meta('og:image:alt', datos.titulo),
    `<meta name="twitter:card" content="summary_large_image">`,
    `<link rel="canonical" href="${escaparHtml(datos.url)}">`,
    '</head>',
    '<body>',
    `<h1>${escaparHtml(datos.titulo)}</h1>`,
    `<p>${escaparHtml(descripcion)}</p>`,
    `<p><a href="${escaparHtml(datos.url)}">Ver el evento en Convoca</a></p>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}
