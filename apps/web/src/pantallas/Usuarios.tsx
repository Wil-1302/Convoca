import { ALCANCES_USUARIOS, ROL_DE_PERSONA, RolUsuario as Roles } from '@convoca/compartido';
import { Search, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  useCrearPersonal,
  useCuentasPendientes,
  useDecidirCuenta,
  useEditarUsuario,
  useRestablecerContrasena,
  useUsuariosAdmin,
} from '../api/consultas';
import { useSesion } from '../session/useSesion';
import { Boton } from '../ui/Boton';
import { EntradaTexto, Selector } from '../ui/Campos';
import { Dialogo } from '../ui/Dialogo';
import { Encabezado } from '../ui/Encabezado';
import { cx } from '../ui/cx';
import { Cargando, EsqueletoFila } from '../ui/Esqueleto';
import { ErrorEnLinea, MensajeError } from '../ui/MensajeError';
import { Vacio } from '../ui/Vacio';
import { Panel } from '../ui/Panel';
import {
  ContrasenaAsignada,
  FilaPendiente,
  FilaUsuario,
  FormularioPersonal,
  FormularioRestablecer,
} from './usuarios/PiezasUsuarios';

/**
 * /admin/usuarios (ADMIN): las cuentas de Convoca. El personal no se registra solo: se crea
 * aqui con su rol; despues se le agregan o quitan roles y se activa o desactiva. Los
 * estudiantes crean su cuenta desde el padron. Sin correo configurado, las cuentas que piden
 * estudiantes y docentes esperan aqui su aprobacion; y aqui se restablece una contrasena.
 */
export function Usuarios() {
  const { usuario: yo, tieneRol } = useSesion();
  const esAdmin = tieneRol('ADMIN');
  const [texto, setTexto] = useState('');
  const [q, setQ] = useState('');
  // Un solo selector: el alcance (personal por defecto) o un rol concreto.
  const [filtro, setFiltro] = useState<string>('personal');
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(texto.trim());
    }, 300);
    return () => {
      clearTimeout(t);
    };
  }, [texto]);
  const rol = Object.values(Roles).find((r) => r === filtro);
  const alcance = ALCANCES_USUARIOS.find((a) => a === filtro);
  const lista = useUsuariosAdmin({
    ...(q ? { q } : {}),
    ...(rol ? { rol } : {}),
    ...(alcance ? { alcance } : {}),
  });
  const crear = useCrearPersonal();
  const editar = useEditarUsuario();
  const [creando, setCreando] = useState(false);
  // Lo que paso al crear la ultima cuenta; en «observado» si el correo no salio.
  const [aviso, setAviso] = useState<{ texto: string; bien: boolean } | null>(null);
  const [asignada, setAsignada] = useState<{
    email: string;
    password: string;
    restablecida: boolean;
  } | null>(null);
  const pendientes = useCuentasPendientes(esAdmin);
  const decidir = useDecidirCuenta();
  const restablecer = useRestablecerContrasena();
  const [restableciendo, setRestableciendo] = useState<{ id: number; email: string } | null>(null);

  if (!esAdmin) {
    return (
      <Vacio ilustracion="acceso" titulo="Esta pantalla es de la administración">
        Aquí se crean las cuentas del personal y se asignan sus roles.
      </Vacio>
    );
  }

  return (
    <>
      <Encabezado
        antetitulo="Administración"
        titulo="Cuentas"
        bajada="Cuentas del personal y sus roles. Estudiantes y docentes del padrón crean la suya."
        accion={
          <Boton
            variante="principal"
            icono={UserPlus}
            onClick={() => {
              setCreando(true);
            }}
          >
            Crear cuenta de personal
          </Boton>
        }
      />
      {asignada && (
        <ContrasenaAsignada
          email={asignada.email}
          password={asignada.password}
          restablecida={asignada.restablecida}
          onListo={() => {
            setAsignada(null);
          }}
        />
      )}
      {aviso && (
        <p
          role="status"
          className={cx(
            'mb-4 rounded-control border p-3 text-[14px]',
            aviso.bien
              ? 'border-aprobado/40 bg-aprobado/10'
              : 'border-observado/40 bg-observado/10',
          )}
        >
          {aviso.texto}
        </p>
      )}
      {pendientes.data && pendientes.data.length > 0 && (
        <Panel
          id="cuentas-pendientes"
          className="mb-6"
          titulo={
            <>
              Pendientes de aprobación{' '}
              <span className="font-cifra text-texto-2">{pendientes.data.length}</span>
            </>
          }
        >
          <p className="mb-3 text-[14px] text-texto-2">
            Las pidieron sin código por correo: aprueba solo a quien reconozcas. Si rechazas una,
            ese correo puede pedirla de nuevo.
          </p>
          <ErrorEnLinea error={decidir.error} />
          <ul className="flex flex-col gap-2" aria-label="Cuentas pendientes de aprobación">
            {pendientes.data.map((c) => (
              <FilaPendiente
                key={c.id}
                cuenta={c}
                ocupado={decidir.isPending}
                onDecidir={(aprobar) => {
                  setAviso(null);
                  decidir.mutate(
                    { id: c.id, aprobar },
                    {
                      onSuccess: () => {
                        setAviso({
                          bien: true,
                          texto: aprobar
                            ? `Aprobaste la cuenta de ${c.email}: ya puede entrar.`
                            : `Rechazaste la cuenta de ${c.email}: el correo quedó libre.`,
                        });
                      },
                    },
                  );
                }}
              />
            ))}
          </ul>
        </Panel>
      )}
      <div role="search" className="mb-4 grid gap-2 sm:grid-cols-[1fr_12rem]">
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-texto-2"
          />
          <EntradaTexto
            type="search"
            aria-label="Buscar cuentas"
            placeholder="Nombre o correo"
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
            }}
            className="pl-9"
          />
        </div>
        <Selector
          aria-label="Mostrar"
          value={filtro}
          onChange={(e) => {
            setFiltro(e.target.value);
          }}
        >
          <option value="personal">Personal</option>
          <option value="estudiantes">Estudiantes</option>
          <option value="todos">Todas las cuentas</option>
          <optgroup label="Por rol">
            {Object.values(Roles).map((r) => (
              <option key={r} value={r}>
                {ROL_DE_PERSONA[r]}
              </option>
            ))}
          </optgroup>
        </Selector>
      </div>
      <ErrorEnLinea error={editar.error} />
      {lista.isPending ? (
        <Cargando etiqueta="Cargando las cuentas">
          <div className="flex flex-col gap-2">
            {[0, 1, 2].map((i) => (
              <EsqueletoFila key={i} />
            ))}
          </div>
        </Cargando>
      ) : lista.isError ? (
        <MensajeError error={lista.error} onReintentar={() => void lista.refetch()} />
      ) : lista.data.length === 0 ? (
        <Vacio ilustracion="busqueda" titulo="Ninguna cuenta coincide">
          Prueba con otro nombre o elige «Todas las cuentas».
        </Vacio>
      ) : (
        <ul className="mt-3 flex flex-col gap-2" aria-label="Cuentas">
          {lista.data.map((u) => (
            <FilaUsuario
              key={u.id}
              usuario={u}
              esYo={u.id === yo?.id}
              ocupado={editar.isPending}
              onCambio={(cambio) => {
                setAviso(null);
                editar.mutate({ id: u.id, cambio });
              }}
              onRestablecer={() => {
                setRestableciendo({ id: u.id, email: u.email });
              }}
            />
          ))}
        </ul>
      )}

      <Dialogo
        abierto={restableciendo !== null}
        titulo="Restablecer contraseña"
        bajada="Una contraseña temporal que se muestra una sola vez."
        onCerrar={() => {
          setRestableciendo(null);
        }}
      >
        {restableciendo && (
          <FormularioRestablecer
            email={restableciendo.email}
            onCancelar={() => {
              setRestableciendo(null);
            }}
            onRestablecer={async (password) => {
              await restablecer.mutateAsync({ id: restableciendo.id, password });
              setAviso(null);
              setAsignada({ email: restableciendo.email, password, restablecida: true });
              setRestableciendo(null);
            }}
          />
        )}
      </Dialogo>

      <Dialogo
        abierto={creando}
        titulo="Crear cuenta de personal"
        bajada="Docentes, tutores, secretaría, dirección, decanato, promotores o administración."
        onCerrar={() => {
          setCreando(false);
        }}
      >
        <FormularioPersonal
          onCancelar={() => {
            setCreando(false);
          }}
          onCrear={async (datos) => {
            const nueva = await crear.mutateAsync(datos);
            setCreando(false);
            setAviso(null);
            // La contrasena se muestra una vez, desde lo que escribio el admin (la API no la
            // devuelve), y se olvida al cerrar el aviso.
            setAsignada({ email: nueva.email, password: datos.password, restablecida: false });
          }}
        />
      </Dialogo>
    </>
  );
}
