import { ALCANCES_USUARIOS, RolUsuario as Roles } from '@convoca/compartido';
import { Search, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCrearPersonal, useEditarUsuario, useUsuariosAdmin } from '../api/consultas';
import { useSesion } from '../session/useSesion';
import { Boton } from '../ui/Boton';
import { EntradaTexto, Selector } from '../ui/Campos';
import { NOMBRES_ROL } from '../ui/catalogos';
import { Dialogo } from '../ui/Dialogo';
import { Encabezado } from '../ui/Encabezado';
import { Cargando, EsqueletoFila } from '../ui/Esqueleto';
import { ErrorEnLinea, MensajeError } from '../ui/MensajeError';
import { Vacio } from '../ui/Vacio';
import { FilaUsuario, FormularioPersonal } from './usuarios/PiezasUsuarios';

/**
 * /admin/usuarios (ADMIN): las cuentas de Convoca. El personal no se registra solo: se crea
 * aqui con su rol; despues se le agregan o quitan roles y se activa o desactiva. Los
 * estudiantes crean su cuenta desde el padron.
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
  const [aviso, setAviso] = useState<string | null>(null);

  if (!esAdmin) {
    return (
      <Vacio ilustracion="carpeta" titulo="Esta pantalla es de la administración">
        Aquí se crean las cuentas del personal y se asignan sus roles.
      </Vacio>
    );
  }

  return (
    <>
      <Encabezado
        antetitulo="Administración"
        titulo="Usuarios"
        bajada="Cuentas del personal y sus roles. Los estudiantes crean la suya desde el padrón."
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
      {aviso && (
        <p
          role="status"
          className="mb-4 rounded-control border border-aprobado/40 bg-aprobado/10 p-3 text-[14px]"
        >
          {aviso}
        </p>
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
                {NOMBRES_ROL[r]}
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
        <Vacio ilustracion="lupa" titulo="Ninguna cuenta coincide">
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
            />
          ))}
        </ul>
      )}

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
            setAviso(`Cuenta creada para ${nueva.email}.`);
          }}
        />
      </Dialogo>
    </>
  );
}
