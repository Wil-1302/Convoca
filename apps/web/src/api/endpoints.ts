/**
 * Endpoints de la API, tipados con los contratos de @convoca/compartido (las fechas llegan
 * como string ISO). Las pantallas no llaman a fetch: usan estas funciones a traves de los
 * hooks de consultas.ts.
 */
import type {
  Ajustes,
  ConfiguracionCorreo,
  ConfigurarCorreo,
  CuentaPendiente,
  CuentaSolicitada,
  SolicitarCuenta,
  TipoParaRegistro,
  TipoPadron,
  Bandeja,
  EditarEventoEntrada,
  PendientesBandeja,
  PeriodoAcademico,
  PeriodoEntrada,
  ClasesAfectadas,
  CrearEvento,
  CrearSolicitud,
  DecisionEntrada,
  DetalleSolicitud,
  EditarSolicitud,
  FichaEvento,
  ListaAvisos,
  Login,
  PaginaEventos,
  PaginaSolicitudes,
  PerfilUsuario,
  TipoTramiteCatalogo,
  ParticipanteSolicitud,
  EstudianteBuscado,
  PersonaBuscada,
  AvisoApp,
  EventoResumen,
  TableroComunidad,
  TableroDireccion,
  TableroEstudiante,
  TableroFirmante,
  CodigoEnviado,
  CompletarRegistro,
  CrearPersonal,
  DatosDelPadron,
  DatosEstudiantePadron,
  EditarUsuario,
  EstudiantePadron,
  FilaPadron,
  FilaRevisada,
  ClaseFila,
  ListadoPadron,
  ResultadoImportar,
  ResultadoQuitar,
  RolUsuario,
  UsuarioAdmin,
  AlcanceUsuarios,
  PersonalCreado,
  PortadaSubida,
} from '@convoca/compartido';
import { api, apiArchivo, json, subirConProgreso } from './cliente';

/** Lo que el formulario de evento manda: las fechas como texto ISO, igual que por JSON. */
export type NuevoEvento = Omit<CrearEvento, 'fechaInicio' | 'fechaFin' | 'inscripcionCierra'> & {
  fechaInicio: string;
  fechaFin: string;
  inscripcionCierra?: string | null;
};

export interface FiltrosCartelera {
  q?: string;
  tipo?: string;
  /** Varios tipos, separados por coma. */
  tipos?: string;
  modalidad?: string;
  etiqueta?: string;
  desde?: string;
  hasta?: string;
  /** Solo los que aun reciben inscripciones. */
  abiertas?: boolean;
  orden?: 'fechaInicio' | 'inscripcionCierra';
  limite?: number;
}

function consulta(parametros: Record<string, string | number | boolean | undefined>): string {
  const busqueda = new URLSearchParams();
  for (const [clave, valor] of Object.entries(parametros)) {
    if (valor !== undefined && valor !== '') busqueda.set(clave, String(valor));
  }
  const texto = busqueda.toString();
  return texto ? `?${texto}` : '';
}

/** Lo que la web sabe de esta instalacion antes de entrar (p. ej. si es la demo). */
export const ajustes = {
  leer: () => api<Ajustes>('/ajustes'),
  /** ADMIN: el correo del panel (sin la contrasena) y el contacto del agregador. */
  correo: () => api<ConfiguracionCorreo>('/ajustes/correo'),
  guardarCorreo: (datos: ConfigurarCorreo) =>
    api<ConfiguracionCorreo>('/ajustes/correo', json('PUT', datos)),
  probarCorreo: (para: string) =>
    api<ConfiguracionCorreo>('/ajustes/correo/prueba', json('POST', { para })),
  guardarContacto: (contacto: string) =>
    api<ConfiguracionCorreo>('/ajustes/agregador', json('PUT', { contacto })),
};

export const auth = {
  login: (credenciales: Login) =>
    api<{ accessToken: string; usuario: PerfilUsuario }>('/auth/login', json('POST', credenciales)),
  logout: () => api<{ sesionCerrada: boolean }>('/auth/logout', json('POST')),
  yo: () => api<PerfilUsuario>('/auth/yo'),
  /** Con sesion: cierra las demas y devuelve la nueva (con su cookie). */
  cambiarContrasena: (actual: string, nueva: string) =>
    api<{ accessToken: string; usuario: PerfilUsuario }>(
      '/auth/contrasena',
      json('POST', { actual, nueva }),
    ),
};

/** Sesion recien abierta (login o registro). */
export interface SesionNueva {
  accessToken: string;
  usuario: PerfilUsuario;
}

/** Registro de estudiantes y recuperacion de contrasena (sin sesion). */
export const cuentas = {
  codigoRegistro: (correo: string) =>
    api<CodigoEnviado>('/auth/registro/codigo', json('POST', { correo })),
  verificarRegistro: (correo: string, codigo: string) =>
    api<DatosDelPadron>('/auth/registro/verificar', json('POST', { correo, codigo })),
  registrar: (datos: CompletarRegistro) => api<SesionNueva>('/auth/registro', json('POST', datos)),
  /** Sin correo configurado: la cuenta queda pendiente de la aprobacion del admin. */
  verificarSinCorreo: (correo: string) =>
    api<TipoParaRegistro>('/auth/registro/sin-correo/verificar', json('POST', { correo })),
  solicitar: (datos: SolicitarCuenta) =>
    api<CuentaSolicitada>('/auth/registro/sin-correo', json('POST', datos)),
  codigoRecuperacion: (correo: string) =>
    api<CodigoEnviado>('/auth/recuperacion/codigo', json('POST', { correo })),
  recuperar: (correo: string, codigo: string, password: string) =>
    api<{ contrasenaCambiada: boolean }>(
      '/auth/recuperacion',
      json('POST', { correo, codigo, password }),
    ),
};

export interface FiltrosPadron {
  q?: string;
  tipo?: TipoPadron;
  anio?: number;
  estado?: EstudiantePadron['estado'];
}

export interface Revision {
  filas: FilaRevisada[];
  cuenta: Record<ClaseFila, number>;
}

export const padron = {
  listar: (filtros: FiltrosPadron) => api<ListadoPadron>(`/padron${consulta({ ...filtros })}`),
  leer: (archivo: File, tipo: TipoPadron) =>
    api<{ filas: FilaPadron[] }>(`/padron/leer${consulta({ nombre: archivo.name, tipo })}`, {
      method: 'POST',
      body: archivo,
      headers: { 'Content-Type': 'application/octet-stream' },
    }),
  revisar: (filas: FilaPadron[]) => api<Revision>('/padron/revisar', json('POST', { filas })),
  importar: (filas: FilaPadron[]) =>
    api<ResultadoImportar>('/padron/importar', json('POST', { filas })),
  plantilla: () => apiArchivo('/padron/plantilla'),
  agregar: (datos: DatosEstudiantePadron) => api<EstudiantePadron>('/padron', json('POST', datos)),
  editar: (id: number, datos: DatosEstudiantePadron) =>
    api<EstudiantePadron>(`/padron/${id}`, json('PATCH', datos)),
  quitar: (ids: number[]) => api<ResultadoQuitar>('/padron/quitar', json('POST', { ids })),
  reincorporar: (id: number) => api<EstudiantePadron>(`/padron/${id}/reincorporar`, json('POST')),
};

export interface FiltrosUsuarios {
  q?: string;
  rol?: RolUsuario;
  alcance?: AlcanceUsuarios;
}

export const administracion = {
  usuarios: (filtros: FiltrosUsuarios) =>
    api<UsuarioAdmin[]>(`/usuarios/admin${consulta({ ...filtros })}`),
  crear: (datos: CrearPersonal) => api<PersonalCreado>('/usuarios', json('POST', datos)),
  editar: (id: number, cambio: EditarUsuario) =>
    api<UsuarioAdmin>(`/usuarios/${id}`, json('PATCH', cambio)),
  pendientes: () => api<CuentaPendiente[]>('/usuarios/pendientes'),
  aprobar: (id: number) => api<UsuarioAdmin>(`/usuarios/${id}/aprobar`, json('POST')),
  rechazar: (id: number) => api<{ rechazada: true }>(`/usuarios/${id}/rechazar`, json('POST')),
  /** Contrasena temporal (la escribe o genera el admin; la API no la devuelve). */
  restablecer: (id: number, password: string) =>
    api<UsuarioAdmin>(`/usuarios/${id}/contrasena`, json('POST', { password })),
};

export const eventos = {
  listar: (filtros: FiltrosCartelera, cursor?: string) =>
    api<PaginaEventos>(`/eventos${consulta({ limite: 24, ...filtros, cursor })}`),
  /** Sube la portada (ya recortada en el navegador) y devuelve su clave para el evento. */
  subirPortada: (imagen: Blob) =>
    api<PortadaSubida>('/eventos/portadas', {
      method: 'POST',
      body: imagen,
      headers: { 'Content-Type': imagen.type },
    }),
  /** El .ics del evento: un enlace comun, que el navegador descarga. */
  urlCalendario: (id: number) => `/api/eventos/${id}/calendario.ics`,
  ficha: (id: number) => api<FichaEvento>(`/eventos/${id}`),
  crear: (evento: NuevoEvento) => api<FichaEvento>('/eventos', json('POST', evento)),
  editar: (id: number, cambios: EditarEventoEntrada) =>
    api<FichaEvento>(`/eventos/${id}`, json('PATCH', cambios)),
  verificar: (id: number) => api<FichaEvento>(`/eventos/${id}/verificar`, json('POST')),
  rechazar: (id: number, motivo: string) =>
    api<FichaEvento>(`/eventos/${id}/rechazar`, json('POST', { motivo })),
  inscribirse: (id: number) => api<unknown>(`/eventos/${id}/inscribirse`, json('POST')),
  cancelarInscripcion: (id: number) => api<unknown>(`/eventos/${id}/inscribirse`, json('DELETE')),
};

export const tiposTramite = {
  listar: () => api<TipoTramiteCatalogo[]>('/tipos-tramite'),
};

export const solicitudes = {
  mias: (cursor?: string) =>
    api<PaginaSolicitudes>(`/solicitudes/mias${consulta({ cursor, limite: 50 })}`),
  detalle: (id: number) => api<DetalleSolicitud>(`/solicitudes/${id}`),
  crear: (entrada: Partial<CrearSolicitud> & { tipo: string }) =>
    api<DetalleSolicitud>('/solicitudes', json('POST', entrada)),
  editar: (id: number, cambios: EditarSolicitud) =>
    api<DetalleSolicitud>(`/solicitudes/${id}`, json('PATCH', cambios)),
  borrar: (id: number) => api<unknown>(`/solicitudes/${id}`, json('DELETE')),
  enviar: (id: number) => api<DetalleSolicitud>(`/solicitudes/${id}/enviar`, json('POST')),
  decidir: (id: number, decision: DecisionEntrada) =>
    api<DetalleSolicitud>(`/solicitudes/${id}/decisiones`, json('POST', decision)),
  clasesAfectadas: (id: number) => api<ClasesAfectadas>(`/solicitudes/${id}/clases-afectadas`),
  /** A una cuenta (usuarioId) o a alguien del padron que quiza no la tiene (padronId). */
  agregarParticipante: (id: number, quien: { usuarioId: number } | { padronId: number }) =>
    api<ParticipanteSolicitud[]>(`/solicitudes/${id}/participantes`, json('POST', quien)),
  buscarEstudiantes: (q: string) =>
    api<EstudianteBuscado[]>(`/solicitudes/estudiantes${consulta({ q })}`),
  subirAdjunto: (
    id: number,
    campo: string,
    archivo: File,
    alAvanzar: (fraccion: number) => void = () => undefined,
  ) =>
    subirConProgreso<DetalleSolicitud>(
      `/solicitudes/${id}/adjuntos${consulta({ campo, nombre: archivo.name })}`,
      archivo,
      alAvanzar,
    ),
  descargarAdjunto: (id: number, documentoId: number) =>
    apiArchivo(`/solicitudes/${id}/adjuntos/${documentoId}`),
  quitarParticipante: (id: number, participanteId: number) =>
    api<ParticipanteSolicitud[]>(
      `/solicitudes/${id}/participantes/${participanteId}`,
      json('DELETE'),
    ),
};

export const usuarios = {
  buscar: (rol: 'DOCENTE' | 'ESTUDIANTE', q?: string) =>
    api<PersonaBuscada[]>(`/usuarios${consulta({ rol, q })}`),
};

export const bandeja = {
  obtener: () => api<Bandeja>('/bandeja'),
  /** Solo los totales: el contador de la navegacion. */
  pendientes: () => api<PendientesBandeja>('/bandeja/pendientes'),
};

export const periodos = {
  listar: () => api<PeriodoAcademico[]>('/periodos'),
  crear: (periodo: PeriodoEntrada) => api<PeriodoAcademico>('/periodos', json('POST', periodo)),
  editar: (id: number, periodo: PeriodoEntrada) =>
    api<PeriodoAcademico>(`/periodos/${id}`, json('PUT', periodo)),
  /** Responde con la lista que queda. */
  borrar: (id: number) => api<PeriodoAcademico[]>(`/periodos/${id}`, json('DELETE')),
};

export const avisos = {
  listar: () => api<ListaAvisos>('/avisos'),
  marcarLeido: (id: number) => api<AvisoApp>(`/avisos/${id}/leido`, json('POST')),
};

export type { EventoResumen };

export const tableros = {
  estudiante: () => api<TableroEstudiante>('/tableros/estudiante'),
  firmante: () => api<TableroFirmante>('/tableros/firmante'),
  direccion: () => api<TableroDireccion>('/tableros/direccion'),
  comunidad: () => api<TableroComunidad>('/tableros/comunidad'),
};
