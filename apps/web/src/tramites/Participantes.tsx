import { useSesion } from '../session/useSesion';
import {
  ROLES_BUSCAN_ESTUDIANTES,
  type DetalleSolicitud,
  type EstudianteBuscado,
  type RolParticipante,
} from '@convoca/compartido';
import { Search, UserMinus, UserPlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useBuscarEstudiantes, useParticipantes } from '../api/consultas';
import { Boton } from '../ui/Boton';
import { EntradaTexto } from '../ui/Campos';
import { Bloque } from '../ui/Esqueleto';
import { FilaPersona } from '../ui/FilaPersona';
import { ErrorEnLinea } from '../ui/MensajeError';
import { nombre, plural } from '../utils/formato';

const ROLES: Record<RolParticipante, string> = {
  LIDER: 'Quien la pide',
  INTEGRANTE: 'Integrante',
  DOCENTE_ACOMPANANTE: 'Docente acompañante',
};

/** La clave de una persona buscada: su cuenta o su fila del padron. */
const claveDe = (e: EstudianteBuscado) =>
  e.usuarioId !== null ? `u${e.usuarioId}` : `p${e.padronId ?? 0}`;

/**
 * Quienes van en la solicitud. Si es editable, el solicitante busca en el padron (tengan
 * cuenta o no) y agrega; a quien no tiene cuenta le llega un correo para crearla y, cuando la
 * crea, ya ve la solicitud en sus tramites.
 */
export function Participantes({
  detalle,
  editable,
}: {
  detalle: DetalleSolicitud;
  editable: boolean;
}) {
  const { tieneRol } = useSesion();
  // Solo quienes arman tramites grupales buscan estudiantes (la API da 403 al resto).
  const puedeBuscar = editable && tieneRol(...ROLES_BUSCAN_ESTUDIANTES);
  const entrada = useRef<HTMLInputElement>(null);
  const [busqueda, setBusqueda] = useState('');
  // Busca cuando dejas de escribir, no por tecla: la API limita las busquedas por minuto.
  const [buscado, setBuscado] = useState('');
  useEffect(() => {
    const espera = setTimeout(() => {
      setBuscado(busqueda);
    }, 300);
    return () => {
      clearTimeout(espera);
    };
  }, [busqueda]);
  const resultados = useBuscarEstudiantes(puedeBuscar ? buscado : '');
  const cambio = useParticipantes(detalle.id);
  const cuentas = new Set(detalle.participantes.map((p) => p.usuarioId));
  const filasPadron = new Set(detalle.participantes.map((p) => p.padronId));
  const yaEsta = (e: EstudianteBuscado) =>
    (e.usuarioId !== null && cuentas.has(e.usuarioId)) ||
    (e.padronId !== null && filasPadron.has(e.padronId));
  const sinCuenta = detalle.participantes.filter((p) => p.usuarioId === null).length;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[14px] text-texto-2">
        {plural(detalle.participantes.length, 'persona', 'personas')}
        {sinCuenta > 0 && ` · ${sinCuenta} sin cuenta todavía`}
      </p>
      <ul
        aria-label="Quiénes van"
        className="flex flex-col divide-y divide-borde rounded-control border border-borde bg-superficie"
      >
        {detalle.participantes.map((p) => (
          <li key={p.id}>
            <FilaPersona
              persona={p}
              sinCuenta={p.usuarioId === null}
              detalle={
                <>
                  {ROLES[p.rol]}
                  {p.codigoAlumno && ` · ${p.codigoAlumno}`}
                </>
              }
              accion={
                editable &&
                p.rol !== 'LIDER' && (
                  <Boton
                    variante="fantasma"
                    icono={UserMinus}
                    aria-label={`Quitar a ${nombre(p)}`}
                    disabled={cambio.isPending}
                    onClick={() => {
                      cambio.mutate({ quitar: p.id });
                    }}
                  />
                )
              }
            />
          </li>
        ))}
      </ul>

      {puedeBuscar && (
        <div className="flex flex-col gap-2">
          <label htmlFor="buscar-companero" className="text-[14px] font-medium">
            Agregar a un compañero
          </label>
          <p id="buscar-companero-ayuda" className="text-[13px] text-texto-2">
            Búscalo en el padrón de la escuela por nombre o código, aunque todavía no tenga cuenta.
          </p>
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-texto-2"
            />
            <EntradaTexto
              ref={entrada}
              id="buscar-companero"
              type="search"
              value={busqueda}
              aria-describedby="buscar-companero-ayuda"
              onChange={(e) => {
                setBusqueda(e.target.value);
              }}
              placeholder="Nombre o código de estudiante"
              className="pl-10"
              autoComplete="off"
            />
          </div>
          {busqueda.trim().length >= 2 &&
            (resultados.isPending || buscado !== busqueda ? (
              <Bloque className="h-14 w-full" />
            ) : resultados.isError ? (
              <ErrorEnLinea error={resultados.error} />
            ) : resultados.data.length === 0 ? (
              <p className="text-[14px] text-texto-2">
                No encontramos a nadie con ese nombre o código en el padrón.
              </p>
            ) : (
              <ul
                aria-label="Resultados"
                className="flex flex-col divide-y divide-borde rounded-control border border-borde bg-elevada"
              >
                {resultados.data.map((e) => {
                  const agregado = yaEsta(e);
                  return (
                    <li key={claveDe(e)}>
                      <FilaPersona
                        persona={e}
                        sinCuenta={e.usuarioId === null}
                        detalle={
                          [e.codigoAlumno, e.anioIngreso && `Ingresó en ${e.anioIngreso}`]
                            .filter(Boolean)
                            .join(' · ') || undefined
                        }
                        accion={
                          agregado ? (
                            <span className="text-[13px] text-texto-2">Ya va</span>
                          ) : (
                            <Boton
                              icono={UserPlus}
                              disabled={cambio.isPending}
                              aria-label={`Agregar a ${nombre(e)}`}
                              onClick={() => {
                                cambio.mutate(
                                  {
                                    agregar:
                                      e.padronId !== null
                                        ? { padronId: e.padronId }
                                        : { usuarioId: e.usuarioId ?? 0 },
                                  },
                                  {
                                    onSuccess: () => {
                                      setBusqueda('');
                                      entrada.current?.focus();
                                    },
                                  },
                                );
                              }}
                            >
                              {/* En el movil, solo el icono: el nombre necesita el ancho. */}
                              <span className="hidden sm:inline">Agregar</span>
                            </Boton>
                          )
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            ))}
          <ErrorEnLinea error={cambio.error} />
        </div>
      )}
    </div>
  );
}
