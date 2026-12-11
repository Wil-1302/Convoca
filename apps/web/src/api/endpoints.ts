/**
 * Endpoints de la API, tipados con los contratos de @convoca/compartido (las fechas llegan
 * como string ISO). Las pantallas no llaman a fetch: usan estas funciones a traves de los
 * hooks de consultas.ts.
 */
import type {
  Bandeja,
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
  TipoTramitePublico,
  PersonaBuscada,
  AvisoApp,
  EventoResumen,
  TableroComunidad,
  TableroDireccion,
  TableroEstudiante,
  TableroFirmante,
} from '@convoca/compartido';
import { api, apiArchivo, json } from './cliente';

/** Lo que el formulario de evento manda: las fechas como texto ISO, igual que por JSON. */
export type NuevoEvento = Omit<CrearEvento, 'fechaInicio' | 'fechaFin' | 'inscripcionCierra'> & {
  fechaInicio: string;
  fechaFin: string;
  inscripcionCierra?: string | null;
};

export interface FiltrosCartelera {
  q?: string;
  modalidad?: string;
  etiqueta?: string;
  desde?: string;
  hasta?: string;
}

function consulta(parametros: Record<string, string | number | boolean | undefined>): string {
  const busqueda = new URLSearchParams();
  for (const [clave, valor] of Object.entries(parametros)) {
    if (valor !== undefined && valor !== '') busqueda.set(clave, String(valor));
  }
  const texto = busqueda.toString();
  return texto ? `?${texto}` : '';
}

export const auth = {
  login: (credenciales: Login) =>
    api<{ accessToken: string; usuario: PerfilUsuario }>('/auth/login', json('POST', credenciales)),
  logout: () => api<{ sesionCerrada: boolean }>('/auth/logout', json('POST')),
  yo: () => api<PerfilUsuario>('/auth/yo'),
};

export const eventos = {
  listar: (filtros: FiltrosCartelera, cursor?: string) =>
    api<PaginaEventos>(`/eventos${consulta({ ...filtros, cursor, limite: 24 })}`),
  ficha: (id: number) => api<FichaEvento>(`/eventos/${id}`),
  crear: (evento: NuevoEvento) => api<FichaEvento>('/eventos', json('POST', evento)),
  verificar: (id: number) => api<FichaEvento>(`/eventos/${id}/verificar`, json('POST')),
  rechazar: (id: number, motivo: string) =>
    api<FichaEvento>(`/eventos/${id}/rechazar`, json('POST', { motivo })),
  inscribirse: (id: number) => api<unknown>(`/eventos/${id}/inscribirse`, json('POST')),
  cancelarInscripcion: (id: number) => api<unknown>(`/eventos/${id}/inscribirse`, json('DELETE')),
};

export const tiposTramite = {
  listar: () => api<TipoTramitePublico[]>('/tipos-tramite'),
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
  agregarParticipante: (id: number, usuarioId: number) =>
    api<DetalleSolicitud>(`/solicitudes/${id}/participantes`, json('POST', { usuarioId })),
  subirAdjunto: (id: number, campo: string, archivo: File) =>
    api<DetalleSolicitud>(
      `/solicitudes/${id}/adjuntos${consulta({ campo, nombre: archivo.name })}`,
      { method: 'POST', body: archivo, headers: { 'Content-Type': archivo.type } },
    ),
  descargarAdjunto: (id: number, documentoId: number) =>
    apiArchivo(`/solicitudes/${id}/adjuntos/${documentoId}`),
  quitarParticipante: (id: number, usuarioId: number) =>
    api<DetalleSolicitud>(`/solicitudes/${id}/participantes/${usuarioId}`, json('DELETE')),
};

export const usuarios = {
  buscar: (rol: 'DOCENTE' | 'ESTUDIANTE', q?: string) =>
    api<PersonaBuscada[]>(`/usuarios${consulta({ rol, q })}`),
};

export const bandeja = {
  obtener: () => api<Bandeja>('/bandeja'),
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
