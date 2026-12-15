/**
 * Datos de la web con TanStack Query: una clave por recurso y las invalidaciones de cada
 * mutacion en un solo lugar.
 */
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {
  ConfigurarCorreo,
  EditarEventoEntrada,
  PeriodoEntrada,
  CrearPersonal,
  DatosEstudiantePadron,
  DecisionEntrada,
  EditarSolicitud,
  EditarUsuario,
} from '@convoca/compartido';
import {
  ajustes,
  administracion,
  avisos,
  padron,
  periodos,
  bandeja,
  eventos,
  solicitudes,
  tableros,
  tiposTramite,
  usuarios,
  type FiltrosCartelera,
  type FiltrosPadron,
  type FiltrosUsuarios,
  type NuevoEvento,
} from './endpoints';

export const claves = {
  ajustes: ['ajustes'] as const,
  cartelera: (filtros: FiltrosCartelera) => ['eventos', 'cartelera', filtros] as const,
  evento: (id: number) => ['eventos', id] as const,
  tiposTramite: ['tipos-tramite'] as const,
  misSolicitudes: ['solicitudes', 'mias'] as const,
  solicitud: (id: number) => ['solicitudes', id] as const,
  clases: (id: number) => ['solicitudes', id, 'clases'] as const,
  bandeja: ['bandeja'] as const,
  /** Bajo ['bandeja']: invalidar la bandeja tambien refresca el contador. */
  pendientes: ['bandeja', 'pendientes'] as const,
  periodos: ['periodos'] as const,
  avisos: ['avisos'] as const,
  docentes: ['usuarios', 'docentes'] as const,
  estudiantes: (q: string) => ['usuarios', 'estudiantes', q] as const,
  tablero: (tablero: string) => ['tableros', tablero] as const,
  padron: (filtros: FiltrosPadron) => ['padron', filtros] as const,
  usuariosAdmin: (filtros: FiltrosUsuarios) => ['usuarios', 'admin', filtros] as const,
  /** Bajo ['usuarios', 'admin']: lo que refresca la lista refresca el contador. */
  cuentasPendientes: ['usuarios', 'admin', 'pendientes'] as const,
  correo: ['ajustes', 'correo'] as const,
};

/** Si esta instalacion es la demo. Sin reintentos ni recarga: si falla, no es la demo. */
export function useAjustes() {
  return useQuery({
    queryKey: claves.ajustes,
    queryFn: ajustes.leer,
    staleTime: Infinity,
    retry: false,
  });
}

// --- Eventos ---------------------------------------------------------------------

export function useCartelera(filtros: FiltrosCartelera) {
  return useInfiniteQuery({
    queryKey: claves.cartelera(filtros),
    queryFn: ({ pageParam }) => eventos.listar(filtros, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (pagina) => pagina.siguienteCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
}

/** El destacado de la cartelera: el verificado que antes cierra su inscripcion. */
export function useEventoDestacado() {
  return useQuery({
    queryKey: [...claves.cartelera({}), 'destacado'],
    queryFn: async () =>
      (await eventos.listar({ abiertas: true, orden: 'inscripcionCierra', limite: 1 }))
        .eventos[0] ?? null,
  });
}

export function useEvento(id: number) {
  return useQuery({ queryKey: claves.evento(id), queryFn: () => eventos.ficha(id) });
}

export function useCrearEvento() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (evento: NuevoEvento) => eventos.crear(evento),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ['eventos'] }),
  });
}

export function useInscripcion(id: number) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (inscribir: boolean) =>
      inscribir ? eventos.inscribirse(id) : eventos.cancelarInscripcion(id),
    onSuccess: () => cliente.invalidateQueries({ queryKey: claves.evento(id) }),
  });
}

/** Quien verifica corrige el evento antes de verificarlo. */
export function useEditarEvento(id: number) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (cambios: EditarEventoEntrada) => eventos.editar(id, cambios),
    onSuccess: async () => {
      await Promise.all([
        cliente.invalidateQueries({ queryKey: claves.bandeja }),
        cliente.invalidateQueries({ queryKey: ['eventos'] }),
      ]);
    },
  });
}

export function useVerificarEvento() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, motivo }: { id: number; motivo?: string }) =>
      motivo === undefined ? eventos.verificar(id) : eventos.rechazar(id, motivo),
    onSuccess: async () => {
      await Promise.all([
        cliente.invalidateQueries({ queryKey: claves.bandeja }),
        cliente.invalidateQueries({ queryKey: ['eventos'] }),
      ]);
    },
  });
}

// --- Tramites --------------------------------------------------------------------

export function useTiposTramite() {
  return useQuery({
    queryKey: claves.tiposTramite,
    queryFn: tiposTramite.listar,
    staleTime: 10 * 60 * 1000,
  });
}

export function useMisSolicitudes() {
  return useQuery({ queryKey: claves.misSolicitudes, queryFn: () => solicitudes.mias() });
}

export function useSolicitud(id: number) {
  return useQuery({ queryKey: claves.solicitud(id), queryFn: () => solicitudes.detalle(id) });
}

export function useClasesAfectadas(id: number, habilitada = true) {
  return useQuery({
    queryKey: claves.clases(id),
    queryFn: () => solicitudes.clasesAfectadas(id),
    enabled: habilitada,
  });
}

/** Guarda el borrador: el PATCH mezcla `datos`, asi que basta mandar lo que cambio. */
export function useGuardarSolicitud(id: number) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (cambios: EditarSolicitud) => solicitudes.editar(id, cambios),
    onSuccess: (detalle) => {
      cliente.setQueryData(claves.solicitud(id), detalle);
      void cliente.invalidateQueries({ queryKey: claves.clases(id) });
    },
  });
}

export function useEnviarSolicitud(id: number) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: () => solicitudes.enviar(id),
    onSuccess: async (detalle) => {
      cliente.setQueryData(claves.solicitud(id), detalle);
      await Promise.all([
        cliente.invalidateQueries({ queryKey: claves.misSolicitudes }),
        cliente.invalidateQueries({ queryKey: ['tableros'] }),
      ]);
    },
  });
}

export type CambioParticipantes =
  { quitar: number } | { agregar: { usuarioId: number } | { padronId: number } };

export function useParticipantes(id: number) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (cambio: CambioParticipantes) =>
      'quitar' in cambio
        ? solicitudes.quitarParticipante(id, cambio.quitar)
        : solicitudes.agregarParticipante(id, cambio.agregar),
    onSuccess: async () => {
      await Promise.all([
        cliente.invalidateQueries({ queryKey: claves.solicitud(id) }),
        cliente.invalidateQueries({ queryKey: claves.clases(id) }),
      ]);
    },
  });
}

// --- Bandeja ---------------------------------------------------------------------

/** Se refresca sola cada minuto: lo que llega a tu paso aparece sin recargar. */
export function useBandeja() {
  return useQuery({ queryKey: claves.bandeja, queryFn: bandeja.obtener, refetchInterval: 60_000 });
}

/** El contador de la navegacion: tambien cada minuto. */
export function usePendientes(habilitada: boolean) {
  return useQuery({
    queryKey: claves.pendientes,
    queryFn: bandeja.pendientes,
    enabled: habilitada,
    refetchInterval: 60_000,
  });
}

export function useDecidir(id: number) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (decision: DecisionEntrada) => solicitudes.decidir(id, decision),
    onSuccess: async (detalle) => {
      cliente.setQueryData(claves.solicitud(id), detalle);
      await Promise.all([
        cliente.invalidateQueries({ queryKey: claves.bandeja }),
        cliente.invalidateQueries({ queryKey: ['tableros'] }),
      ]);
    },
  });
}

// --- Avisos ----------------------------------------------------------------------

export function useAvisos(habilitada: boolean) {
  return useQuery({
    queryKey: claves.avisos,
    queryFn: avisos.listar,
    enabled: habilitada,
    refetchInterval: 60_000,
  });
}

export function useMarcarLeido() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => avisos.marcarLeido(id),
    onSuccess: () => cliente.invalidateQueries({ queryKey: claves.avisos }),
  });
}

// --- Personas y adjuntos -----------------------------------------------------------

export function useDocentes(habilitada = true) {
  return useQuery({
    queryKey: claves.docentes,
    queryFn: () => usuarios.buscar('DOCENTE'),
    staleTime: 10 * 60 * 1000,
    enabled: habilitada,
  });
}

/** Busca companeros desde 2 letras: en el padron (tengan cuenta o no) y entre las cuentas. */
export function useBuscarEstudiantes(q: string) {
  const texto = q.trim();
  return useQuery({
    queryKey: claves.estudiantes(texto),
    queryFn: () => solicitudes.buscarEstudiantes(texto),
    enabled: texto.length >= 2,
    placeholderData: keepPreviousData,
  });
}

/**
 * Eventos para un tramite: busca en todos (no solo en la primera pagina de la cartelera),
 * los de los tipos desde los que se pide ese tramite y que no terminaron.
 */
export function useEventosParaTramite(q: string, tipos: readonly string[], desde: string) {
  const texto = q.trim();
  return useQuery({
    queryKey: ['eventos', 'para-tramite', texto, tipos.join(','), desde] as const,
    queryFn: () =>
      eventos.listar({ q: texto || undefined, tipos: tipos.join(','), desde, limite: 20 }),
    enabled: tipos.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

export function useSubirAdjunto(id: number) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({
      campo,
      archivo,
      alAvanzar,
    }: {
      campo: string;
      archivo: File;
      alAvanzar?: (fraccion: number) => void;
    }) => solicitudes.subirAdjunto(id, campo, archivo, alAvanzar),
    onSuccess: (detalle) => {
      cliente.setQueryData(claves.solicitud(id), detalle);
    },
  });
}

// --- Tableros del Inicio -------------------------------------------------------------

/** Los tableros son datos vivos: se refrescan solos cada minuto mientras estan a la vista. */
const VIVO = { refetchInterval: 60_000, staleTime: 30_000 } as const;

export function useTableroEstudiante(activo: boolean) {
  return useQuery({
    queryKey: claves.tablero('estudiante'),
    queryFn: tableros.estudiante,
    enabled: activo,
    ...VIVO,
  });
}

export function useTableroFirmante(activo: boolean) {
  return useQuery({
    queryKey: claves.tablero('firmante'),
    queryFn: tableros.firmante,
    enabled: activo,
    ...VIVO,
  });
}

export function useTableroDireccion(activo: boolean) {
  return useQuery({
    queryKey: claves.tablero('direccion'),
    queryFn: tableros.direccion,
    enabled: activo,
    ...VIVO,
  });
}

export function useTableroComunidad(activo: boolean) {
  return useQuery({
    queryKey: claves.tablero('comunidad'),
    queryFn: tableros.comunidad,
    enabled: activo,
    ...VIVO,
  });
}

// --- Padron y cuentas (ADMIN) --------------------------------------------------------

export function usePadron(filtros: FiltrosPadron) {
  return useQuery({
    queryKey: claves.padron(filtros),
    queryFn: () => padron.listar(filtros),
    placeholderData: keepPreviousData,
  });
}

/** Alta o edicion de un estudiante del padron (sin id: alta). */
export function useGuardarEstudiante() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id?: number; datos: DatosEstudiantePadron }) =>
      id === undefined ? padron.agregar(datos) : padron.editar(id, datos),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ['padron'] }),
  });
}

export function useQuitarDelPadron() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (ids: number[]) => padron.quitar(ids),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ['padron'] }),
  });
}

export function useReincorporar() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => padron.reincorporar(id),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ['padron'] }),
  });
}

export function useUsuariosAdmin(filtros: FiltrosUsuarios) {
  return useQuery({
    queryKey: claves.usuariosAdmin(filtros),
    queryFn: () => administracion.usuarios(filtros),
    placeholderData: keepPreviousData,
  });
}

export function useCrearPersonal() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (datos: CrearPersonal) => administracion.crear(datos),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ['usuarios', 'admin'] }),
  });
}

/** Cuentas pedidas sin correo que esperan al ADMIN (y el contador de la navegacion). */
export function useCuentasPendientes(habilitada = true) {
  return useQuery({
    queryKey: claves.cuentasPendientes,
    queryFn: administracion.pendientes,
    enabled: habilitada,
    refetchInterval: 60_000,
  });
}

export function useDecidirCuenta() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, aprobar }: { id: number; aprobar: boolean }): Promise<void> => {
      if (aprobar) await administracion.aprobar(id);
      else await administracion.rechazar(id);
    },
    onSuccess: () => cliente.invalidateQueries({ queryKey: ['usuarios', 'admin'] }),
  });
}

export function useRestablecerContrasena() {
  return useMutation({
    mutationFn: ({ id, password }: { id: number; password: string }) =>
      administracion.restablecer(id, password),
  });
}

/** ADMIN: el correo del panel. Al guardarlo o probarlo cambia /ajustes (registro con codigo o no). */
export function useCorreo() {
  return useQuery({ queryKey: claves.correo, queryFn: ajustes.correo });
}

export function useGuardarCorreo() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (
      accion:
        | { que: 'guardar'; datos: ConfigurarCorreo }
        | { que: 'probar'; para: string }
        | { que: 'contacto'; contacto: string },
    ) =>
      accion.que === 'guardar'
        ? ajustes.guardarCorreo(accion.datos)
        : accion.que === 'probar'
          ? ajustes.probarCorreo(accion.para)
          : ajustes.guardarContacto(accion.contacto),
    onSuccess: (configuracion) => {
      cliente.setQueryData(claves.correo, configuracion);
      void cliente.invalidateQueries({ queryKey: claves.ajustes, exact: true });
    },
  });
}

export function useEditarUsuario() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, cambio }: { id: number; cambio: EditarUsuario }) =>
      administracion.editar(id, cambio),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ['usuarios', 'admin'] }),
  });
}

// --- Periodos academicos ---------------------------------------------------------

export function usePeriodos(habilitada = true) {
  return useQuery({ queryKey: claves.periodos, queryFn: periodos.listar, enabled: habilitada });
}

/** Crear (sin id) o editar un periodo. Los tableros cuentan por ellos. */
export function useGuardarPeriodo() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, periodo }: { id?: number; periodo: PeriodoEntrada }) =>
      id === undefined ? periodos.crear(periodo) : periodos.editar(id, periodo),
    onSuccess: async () => {
      await Promise.all([
        cliente.invalidateQueries({ queryKey: claves.periodos }),
        cliente.invalidateQueries({ queryKey: ['tableros'] }),
      ]);
    },
  });
}

export function useBorrarPeriodo() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => periodos.borrar(id),
    onSuccess: async (lista) => {
      cliente.setQueryData(claves.periodos, lista);
      await cliente.invalidateQueries({ queryKey: ['tableros'] });
    },
  });
}
