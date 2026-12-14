import type { ClasesAfectadas } from '@convoca/compartido';
import { CalendarOff, CalendarX2, UserRoundX } from 'lucide-react';
import { diaDeAgenda, nombre, plural } from '../utils/formato';

interface Entrada {
  clave: string;
  curso: string;
  codigo: string;
  docente: string;
  horaInicio: string;
  horaFin: string;
  quienes: string[];
}

/** Las clases de todos los participantes juntas, por dia y por hora; una clase, una vez. */
function porDia(datos: ClasesAfectadas): [string, Entrada[]][] {
  const dias = new Map<string, Map<string, Entrada>>();
  for (const { usuario, clases } of datos.participantes) {
    for (const c of clases) {
      const delDia = dias.get(c.fecha) ?? new Map<string, Entrada>();
      dias.set(c.fecha, delDia);
      const clave = `${c.curso.id}-${c.horaInicio}`;
      const entrada = delDia.get(clave) ?? {
        clave,
        curso: c.curso.nombre,
        codigo: c.curso.codigo,
        docente: nombre(c.docente),
        horaInicio: c.horaInicio,
        horaFin: c.horaFin,
        quienes: [],
      };
      entrada.quienes.push(nombre(usuario));
      delDia.set(clave, entrada);
    }
  }
  return [...dias.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([fecha, clases]) => [
      fecha,
      [...clases.values()].sort((a, b) => a.horaInicio.localeCompare(b.horaInicio)),
    ]);
}

/**
 * Las clases que se pierden como una agenda: un bloque por dia y, en cada uno, la hora, el
 * curso y su docente (a quien se le avisara). Si van varios, quien la pierde.
 */
export function AgendaClases({ datos }: { datos: ClasesAfectadas }) {
  const { total, origen, sinCuenta } = datos;
  const pendientes = sinCuenta > 0 && (
    <p className="flex items-start gap-2 text-[13px] text-texto-2">
      <UserRoundX aria-hidden className="mt-0.5 size-4 shrink-0" />
      {sinCuenta === 1
        ? 'Falta 1 participante que todavía no crea su cuenta: sus clases se sumarán cuando la cree.'
        : `Faltan ${sinCuenta} participantes que todavía no crean su cuenta: sus clases se sumarán cuando la creen.`}
    </p>
  );

  if (origen === 'SIN_FECHAS') {
    return (
      <p className="text-[14px] text-texto-2">
        Cuando indiques las fechas de salida y retorno, aquí verás las clases que se pierden.
      </p>
    );
  }
  const sinHorario = datos.sinHorario > 0 && (
    <p className="flex items-start gap-2 text-[13px] text-texto-2">
      <CalendarOff aria-hidden className="mt-0.5 size-4 shrink-0" />
      {datos.sinHorario === 1
        ? 'De 1 participante todavía no tenemos el horario: sus clases no se cuentan aquí.'
        : `De ${datos.sinHorario} participantes todavía no tenemos el horario: sus clases no se cuentan aquí.`}
    </p>
  );

  if (
    total.clases === 0 &&
    datos.sinHorario > 0 &&
    datos.sinHorario === datos.participantes.length
  ) {
    return (
      <div className="flex flex-col gap-2">
        <p className="flex items-start gap-2 text-[14px]">
          <CalendarOff aria-hidden className="mt-0.5 size-4 shrink-0 text-observado" />
          Todavía no tenemos el horario de clases: no sabemos qué clases se pierden. Revísalo con
          los docentes de cada curso.
        </p>
        {pendientes}
      </div>
    );
  }
  if (total.clases === 0) {
    return (
      <div className="flex flex-col gap-2">
        <p className="flex items-center gap-2 text-[14px]">
          <CalendarX2 aria-hidden className="size-4 text-apoyo" />
          No se pierde ninguna clase en esas fechas.
        </p>
        {sinHorario}
        {pendientes}
      </div>
    );
  }

  const varios = datos.participantes.length > 1;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[17px] font-medium">
        Se pierden <span className="font-cifra">{plural(total.clases, 'clase', 'clases')}</span> de{' '}
        <span className="font-cifra">{plural(total.cursos, 'curso', 'cursos')}</span>
        {origen === 'EVENTO' && (
          <span className="font-normal text-texto-2"> (según las fechas del evento)</span>
        )}
      </p>
      <ol className="flex flex-col gap-3" aria-label="Clases por día">
        {porDia(datos).map(([fecha, clases]) => (
          <li key={fecha} className="rounded-control border border-borde bg-elevada">
            <h4 className="border-b border-borde px-3 py-2 font-cifra text-[12px] tracking-[0.08em] text-texto-2 uppercase">
              {diaDeAgenda(fecha)}
            </h4>
            <ul className="flex flex-col divide-y divide-borde">
              {clases.map((c) => (
                <li key={c.clave} className="flex gap-3 px-3 py-2.5">
                  <span className="w-[92px] shrink-0 font-cifra text-[13px] text-texto tabular-nums">
                    {c.horaInicio}–{c.horaFin}
                  </span>
                  <span className="min-w-0 flex-1 text-[14px]">
                    <span className="block font-medium">{c.curso}</span>
                    <span className="block text-[13px] text-texto-2">Docente: {c.docente}</span>
                    {varios && (
                      <span className="block text-[13px] text-texto-2">
                        La pierde{c.quienes.length > 1 ? 'n' : ''}: {c.quienes.join(', ')}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      {sinHorario}
      {pendientes}
    </div>
  );
}
