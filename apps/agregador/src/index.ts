/**
 * Agregador de convocatorias externas.
 *
 *   npm run agregador                         todas las fuentes activas
 *   npm run agregador -- --fuente=devpost     solo una
 *   npm run agregador -- --dry-run            muestra lo que haria, sin escribir
 *
 * Sale con codigo 1 si alguna fuente fallo entera (las demas igual se procesan), para
 * que el cron lo note.
 */
import { parseArgs } from 'node:util';
import { crearPrisma } from './bd.js';
import { cargarEnv } from './config/env.js';
import { correr, type ResumenFuente } from './corrida.js';
import { FUENTES } from './fuentes/index.js';
import { crearClienteHttp } from './http.js';

function imprimirResumen(resumenes: ResumenFuente[], dryRun: boolean): void {
  const filas = [
    ['fuente', 'nuevos', 'actualizados', 'sin cambios', 'con error'],
    ...resumenes.map((r) => [
      r.codigo,
      String(r.nuevos),
      String(r.actualizados),
      r.editadosAMano > 0 ? `${r.sinCambios} (${r.editadosAMano} a mano)` : String(r.sinCambios),
      String(r.errores),
    ]),
  ];
  const anchos = filas[0]?.map((_, i) => Math.max(...filas.map((f) => f[i]?.length ?? 0))) ?? [];
  console.log(`\nResumen${dryRun ? ' (dry-run: no se escribio nada)' : ''}:`);
  for (const fila of filas) {
    console.log(`  ${fila.map((celda, i) => celda.padEnd(anchos[i] ?? 0)).join('  ')}`);
  }
  for (const r of resumenes) {
    if (r.avisados > 0) console.log(`  * ${r.codigo}: ${r.avisados} avisos a inscritos`);
    if (r.fallo) console.log(`  ! ${r.codigo}: ${r.fallo}`);
    for (const detalle of r.detalles) console.log(`  - ${r.codigo}: ${detalle}`);
  }
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      fuente: { type: 'string' },
      'dry-run': { type: 'boolean', default: false },
    },
  });
  const dryRun = values['dry-run'];
  const env = cargarEnv();
  const prisma = crearPrisma(env.DATABASE_URL);

  try {
    // El contacto del User-Agent: el que el ADMIN puso en el panel, si puso uno.
    const ajustes = await prisma.configuracion.findUnique({
      where: { id: 1 },
      select: { contactoAgregador: true },
    });
    const contacto = ajustes?.contactoAgregador ?? null;
    if (!contacto) console.log('Sin correo de contacto en el panel: el User-Agent va sin el.');
    const resumenes = await correr({
      prisma,
      http: crearClienteHttp({ contacto }),
      fuentes: FUENTES,
      ...(values.fuente ? { soloCodigo: values.fuente } : {}),
      dryRun,
      log: (mensaje) => {
        console.log(mensaje);
      },
    });
    imprimirResumen(resumenes, dryRun);
    return resumenes.some((r) => r.fallo !== null) ? 1 : 0;
  } finally {
    await prisma.$disconnect();
  }
}

main().then(
  (codigo) => {
    process.exitCode = codigo;
  },
  (error: unknown) => {
    console.error('[agregador]', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  },
);
