import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  construirEsquemaDatos,
  EstadoSolicitud,
  ModalidadEvento,
  TipoEvento,
} from '@convoca/compartido';
import { Fragment } from 'react';
import { Aviso, Cargando, Vacio } from '../components/Feedback';
import { Marco } from '../layouts/Marco';
import { SesionProveedor } from '../session/Sesion';
import { useSesion } from '../session/useSesion';
import { api, ErrorApi, json } from '../services/api';
import type {
  DetalleSolicitud,
  EventoResumen,
  FichaEvento,
  PaginaEventos,
  PaginaSolicitudes,
  SolicitudResumen,
  TipoTramitePublico,
} from '../types';
import { fecha, hoyEnLima, nombreCompleto, valorCampo } from '../utils/formato';
import { mensaje } from '../utils/errores';

export function App() {
  return (
    <SesionProveedor>
      <Aplicacion />
    </SesionProveedor>
  );
}

function Aplicacion() {
  const { usuario, cargando, cerrar } = useSesion();
  const ruta = window.location.pathname;
  if (cargando)
    return (
      <main className="pantalla-carga" aria-live="polite">
        Conectando con Convoca…
      </main>
    );
  if (!usuario) return <Login />;
  return (
    <Marco usuario={usuario} ruta={ruta} alCerrar={cerrar}>
      {ruta === '/eventos' || ruta.startsWith('/eventos/') || ruta === '/inscripciones' ? (
        <Eventos soloInscritos={ruta === '/inscripciones'} />
      ) : ruta.startsWith('/solicitudes/') ? (
        <DetalleSolicitud id={Number(ruta.split('/')[2])} />
      ) : ruta === '/solicitudes' ? (
        <Solicitudes />
      ) : ruta === '/nuevo-tramite' ? (
        <NuevoTramite />
      ) : ruta === '/perfil' ? (
        <Perfil />
      ) : ruta === '/institucional' ? (
        <Institucional />
      ) : (
        <Inicio />
      )}
    </Marco>
  );
}

function Login() {
  const { iniciar } = useSesion();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setEnviando(true);
    setError('');
    try {
      await iniciar({ email, password });
    } catch (e) {
      setError(
        e instanceof ErrorApi && e.status === 401
          ? 'El correo o la contraseña no son correctos.'
          : mensaje(e),
      );
    } finally {
      setEnviando(false);
    }
  }
  return (
    <main className="login-fondo">
      <section className="login-panel">
        <a className="marca" href="/">
          C<span>·</span> Convoca
        </a>
        <p className="kicker">UNDAC · INGENIERÍA DE SISTEMAS</p>
        <h1>Tu próxima oportunidad empieza aquí.</h1>
        <p className="login-texto">
          Ingresa para descubrir eventos y gestionar tus trámites académicos.
        </p>
        <form onSubmit={(e) => void enviar(e)} className="formulario">
          <label>
            Correo institucional
            <input
              required
              autoComplete="username"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
              }}
            />
          </label>
          <label>
            Contraseña
            <input
              required
              autoComplete="current-password"
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
              }}
            />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="boton-principal" disabled={enviando}>
            {enviando ? 'Ingresando…' : 'Iniciar sesión'} <span>→</span>
          </button>
        </form>
        <p className="nota-login">La recuperación de contraseña aún no está disponible.</p>
      </section>
      <div className="login-decoracion">
        <div className="decoracion-circulo" />
        <p>
          CONVOCATORIAS
          <br />
          QUE MUEVEN
          <br />
          <em>IDEAS.</em>
        </p>
        <span>Pasco · Perú</span>
      </div>
    </main>
  );
}

function Inicio() {
  const { usuario } = useSesion();
  const [eventos, setEventos] = useState<EventoResumen[]>([]);
  const [solicitudes, setSolicitudes] = useState<SolicitudResumen[]>([]);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    let activo = true;
    Promise.all([
      api<PaginaEventos>(`/eventos?limite=6&desde=${hoyEnLima()}`),
      api<PaginaSolicitudes>('/solicitudes/mias?limite=5'),
    ])
      .then(([e, s]) => {
        if (activo) {
          setEventos(e.eventos);
          setSolicitudes(s.solicitudes);
        }
      })
      .catch((e: unknown) => {
        if (activo) setError(mensaje(e));
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, []);
  const proximos = useMemo(
    () => eventos.filter((e) => new Date(e.fechaFin) >= new Date()).slice(0, 3),
    [eventos],
  );
  return (
    <>
      <div className="bienvenida">
        <div>
          <p className="kicker">
            {new Intl.DateTimeFormat('es-PE', {
              weekday: 'long',
              day: '2-digit',
              month: 'long',
              timeZone: 'America/Lima',
            })
              .format(new Date())
              .toLocaleUpperCase('es-PE')}
          </p>
          <h1>Hola, {usuario?.nombres.split(' ')[0]}.</h1>
          <p>Encuentra tu siguiente reto y mantén tus gestiones en orden.</p>
        </div>
        <a className="boton-principal compacto" href="/eventos">
          Explorar eventos <span>→</span>
        </a>
      </div>
      {error && <Aviso texto={error} />}
      {cargando ? (
        <Cargando />
      ) : (
        <>
          <div className="resumen-grid">
            <article className="resumen tarjeta-oscura">
              <span>EVENTOS CARGADOS</span>
              <strong>{eventos.length}</strong>
              <small>de hasta 6 consultados para este resumen</small>
              <a href="/eventos">Ver cartelera ↗</a>
            </article>
            <article className="resumen">
              <span>SOLICITUDES RECIENTES</span>
              <strong>{solicitudes.length}</strong>
              <small>de hasta 5 consultadas para este resumen</small>
              <a href="/solicitudes">Revisar solicitudes ↗</a>
            </article>
            <article className="resumen">
              <span>APROBADAS ENTRE LAS RECIENTES</span>
              <strong>
                {
                  solicitudes.filter(
                    (s) =>
                      s.estado === 'APROBADA' || s.estado === 'EN_CURSO' || s.estado === 'CERRADA',
                  ).length
                }
              </strong>
              <small>solicitudes aprobadas entre las últimas consultadas</small>
              <a href="/nuevo-tramite">Crear trámite ↗</a>
            </article>
          </div>
          <section className="seccion">
            <div className="titulo-seccion">
              <div>
                <p className="kicker">NO TE LO PIERDAS</p>
                <h2>Próximas oportunidades</h2>
              </div>
              <a href="/eventos">Ver todos →</a>
            </div>
            {proximos.length ? (
              <div className="eventos-grid">
                {proximos.map((e) => (
                  <TarjetaEvento key={e.id} evento={e} />
                ))}
              </div>
            ) : (
              <Vacio texto="Todavía no hay eventos próximos disponibles." />
            )}
          </section>
          <section className="seccion">
            <div className="titulo-seccion">
              <div>
                <p className="kicker">SEGUIMIENTO</p>
                <h2>Actividad reciente</h2>
              </div>
              <a href="/solicitudes">Todas las solicitudes →</a>
            </div>
            {solicitudes.length ? (
              <ListaSolicitudes solicitudes={solicitudes.slice(0, 4)} />
            ) : (
              <Vacio texto="Aún no tienes solicitudes. Cuando crees un trámite, aparecerá aquí." />
            )}
          </section>
        </>
      )}
    </>
  );
}

function Eventos({ soloInscritos }: { soloInscritos: boolean }) {
  const [items, setItems] = useState<EventoResumen[]>([]);
  const [siguiente, setSiguiente] = useState<string | null>(null);
  const [filtros, setFiltros] = useState({
    q: '',
    tipo: '',
    modalidad: '',
    desde: '',
    hasta: '',
    gratuito: false,
  });
  const [filtrosAplicados, setFiltrosAplicados] = useState(filtros);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const [accion, setAccion] = useState<number | null>(null);
  const peticionActual = useRef<AbortController | null>(null);
  const esDetalle = /^\/eventos\/\d+$/.test(window.location.pathname);
  const cargar = useCallback(
    async (cursorActual: string | null = null, actualizar = false) => {
      peticionActual.current?.abort();
      const controlador = new AbortController();
      peticionActual.current = controlador;
      const params = new URLSearchParams({ limite: '20' });
      if (filtrosAplicados.q) params.set('q', filtrosAplicados.q);
      if (filtrosAplicados.tipo) params.set('tipo', filtrosAplicados.tipo);
      if (filtrosAplicados.modalidad) params.set('modalidad', filtrosAplicados.modalidad);
      if (filtrosAplicados.desde) params.set('desde', filtrosAplicados.desde);
      if (filtrosAplicados.hasta) params.set('hasta', filtrosAplicados.hasta);
      if (filtrosAplicados.gratuito) params.set('gratuito', 'true');
      if (cursorActual) params.set('cursor', cursorActual);
      try {
        const pagina = await api<PaginaEventos>(`/eventos?${params}`, {
          signal: controlador.signal,
        });
        if (controlador.signal.aborted) return;
        setError('');
        setItems((actuales) => (actualizar ? [...actuales, ...pagina.eventos] : pagina.eventos));
        setSiguiente(pagina.siguienteCursor);
      } catch (e) {
        if (controlador.signal.aborted) return;
        setError(mensaje(e));
      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
          peticionActual.current = null;
        }
      }
    },
    [filtrosAplicados],
  );
  useEffect(() => {
    if (soloInscritos || esDetalle) return;
    let cancelado = false;
    void Promise.resolve().then(() => {
      if (!cancelado) void cargar();
    });
    return () => {
      cancelado = true;
      peticionActual.current?.abort();
    };
  }, [cargar, soloInscritos, esDetalle]);
  async function inscribir(evento: EventoResumen) {
    if (!window.confirm(`¿Confirmas tu inscripción a “${evento.titulo}”?`)) return;
    setAccion(evento.id);
    setError('');
    try {
      await api(`/eventos/${evento.id}/inscribirse`, json('POST'));
      window.alert('Tu inscripción quedó registrada.');
    } catch (e) {
      setError(mensaje(e));
    } finally {
      setAccion(null);
    }
  }
  if (soloInscritos) {
    return (
      <>
        <div className="titulo-pagina">
          <div>
            <p className="kicker">CARTELERA EIS</p>
            <h1>Mis inscripciones</h1>
          </div>
        </div>
        <Aviso texto="La API todavía no ofrece un endpoint para listar tus inscripciones. Puedes inscribirte desde la cartelera; esta vista se completará cuando el backend exponga esa consulta." />
      </>
    );
  }
  return (
    <>
      <div className="titulo-pagina">
        <div>
          <p className="kicker">CARTELERA EIS</p>
          <h1>Eventos para ti</h1>
          <p>Convocatorias académicas verificadas para dar el siguiente paso.</p>
        </div>
      </div>
      <form
        className="filtros"
        onSubmit={(e) => {
          e.preventDefault();
          setCargando(true);
          setError('');
          setItems([]);
          setSiguiente(null);
          setFiltrosAplicados({ ...filtros });
        }}
      >
        <label className="buscador">
          Buscar
          <input
            placeholder="Título u organizador"
            value={filtros.q}
            onChange={(e) => {
              setFiltros({ ...filtros, q: e.target.value });
            }}
          />
        </label>
        <label>
          Tipo
          <select
            value={filtros.tipo}
            onChange={(e) => {
              setFiltros({ ...filtros, tipo: e.target.value });
            }}
          >
            <option value="">Todos</option>
            {Object.values(TipoEvento).map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          Modalidad
          <select
            value={filtros.modalidad}
            onChange={(e) => {
              setFiltros({ ...filtros, modalidad: e.target.value });
            }}
          >
            <option value="">Todas</option>
            {Object.values(ModalidadEvento).map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <label>
          Desde
          <input
            type="date"
            value={filtros.desde}
            onChange={(e) => {
              setFiltros({ ...filtros, desde: e.target.value });
            }}
          />
        </label>
        <label>
          Hasta
          <input
            type="date"
            value={filtros.hasta}
            onChange={(e) => {
              setFiltros({ ...filtros, hasta: e.target.value });
            }}
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={filtros.gratuito}
            onChange={(e) => {
              setFiltros({ ...filtros, gratuito: e.target.checked });
            }}
          />{' '}
          Gratuitos
        </label>
        <button className="boton-secundario">Buscar</button>
      </form>
      {error && <Aviso texto={error} />}
      {esDetalle ? null : cargando && !items.length ? (
        <Cargando />
      ) : items.length ? (
        <div className="eventos-grid">
          {items.map((ev) => (
            <article className="evento-card" key={ev.id}>
              <div className="evento-cabecera">
                <span className="etiqueta">{ev.tipo.replaceAll('_', ' ')}</span>
                <span className="verificado">✓ Verificado</span>
              </div>
              <p className="evento-fecha">{fecha(ev.fechaInicio)}</p>
              <h3>{ev.titulo}</h3>
              <p className="organizador">{ev.organizador}</p>
              <div className="evento-meta">
                <span>{ev.modalidad}</span>
                <span>{ev.ciudad ?? 'Por confirmar'}</span>
              </div>
              <div className="insignias">
                {ev.costo === null || Number(ev.costo) === 0 ? (
                  <span>Gratuito</span>
                ) : (
                  <span>
                    {ev.moneda} {ev.costo}
                  </span>
                )}
                {ev.otorgaCertificado && <span>Certificado</span>}
              </div>
              <div className="evento-pie">
                <a href={`/eventos/${ev.id}`}>Ver detalles ↗</a>
                <button disabled={accion === ev.id} onClick={() => void inscribir(ev)}>
                  {accion === ev.id ? 'Enviando…' : 'Inscribirme'}
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Vacio texto="No encontramos eventos con esos filtros." />
      )}
      {siguiente && (
        <button
          className="boton-secundario cargar-mas"
          disabled={cargando}
          onClick={() => {
            setCargando(true);
            void cargar(siguiente, true);
          }}
        >
          Cargar más eventos
        </button>
      )}
      {esDetalle && <DetalleEvento id={Number(window.location.pathname.split('/').pop())} />}
    </>
  );
}

function TarjetaEvento({ evento }: { evento: EventoResumen }) {
  return (
    <article className="evento-card">
      <div className="evento-cabecera">
        <span className="etiqueta">{evento.tipo.replaceAll('_', ' ')}</span>
        <span className="verificado">✓ Verificado</span>
      </div>
      <p className="evento-fecha">{fecha(evento.fechaInicio)}</p>
      <h3>{evento.titulo}</h3>
      <p className="organizador">{evento.organizador}</p>
      <div className="evento-meta">
        <span>{evento.modalidad}</span>
        <span>{evento.ciudad ?? 'Por confirmar'}</span>
      </div>
      <div className="insignias">
        {evento.otorgaCertificado && <span>Certificado</span>}
        {(evento.costo === null || Number(evento.costo) === 0) && <span>Gratuito</span>}
      </div>
      <div className="evento-pie">
        <a href={`/eventos/${evento.id}`}>Ver convocatoria ↗</a>
      </div>
    </article>
  );
}

function DetalleEvento({ id }: { id: number }) {
  const [evento, setEvento] = useState<FichaEvento | null>(null);
  const [error, setError] = useState('');
  const cerrarRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const cerrarConEscape = (tecla: KeyboardEvent): void => {
      if (tecla.key === 'Escape') window.location.href = '/eventos';
    };
    document.addEventListener('keydown', cerrarConEscape);
    void api<FichaEvento>(`/eventos/${id}`)
      .then(setEvento)
      .catch((e: unknown) => {
        setError(mensaje(e));
      });
    return () => {
      document.removeEventListener('keydown', cerrarConEscape);
    };
  }, [id]);
  useEffect(() => {
    if (evento) cerrarRef.current?.focus();
  }, [evento]);
  if (error) return <Aviso texto={error} />;
  if (!evento) return <Cargando />;
  return (
    <section
      className="modal-evento"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-evento"
    >
      <button
        ref={cerrarRef}
        className="cerrar-modal"
        aria-label="Cerrar detalle"
        onClick={() => {
          window.location.href = '/eventos';
        }}
      >
        ×
      </button>
      <p className="kicker">
        {evento.tipo.replaceAll('_', ' ')} · {evento.modalidad} · Evento #{evento.id}
      </p>
      <h2 id="titulo-evento">{evento.titulo}</h2>
      <p>{evento.descripcion}</p>
      <dl>
        <dt>Organiza</dt>
        <dd>{evento.organizador}</dd>
        <dt>Fecha</dt>
        <dd>
          {fecha(evento.fechaInicio)} – {fecha(evento.fechaFin)}
        </dd>
        <dt>Lugar</dt>
        <dd>
          {evento.sede ?? 'Por confirmar'} · {evento.ciudad ?? evento.pais}
        </dd>
        <dt>Inscripción hasta</dt>
        <dd>{fecha(evento.inscripcionCierra)}</dd>
        <dt>Participación</dt>
        <dd>
          {evento.inscritos} inscritos · {evento.equipos} equipos
        </dd>
      </dl>
      {evento.urlOficial && (
        <a className="boton-principal" href={evento.urlOficial} target="_blank" rel="noreferrer">
          Convocatoria oficial ↗
        </a>
      )}
    </section>
  );
}

function Solicitudes() {
  const [pagina, setPagina] = useState<PaginaSolicitudes | null>(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const [estado, setEstado] = useState('');
  const [tipoCodigo, setTipoCodigo] = useState('');
  const [tipos, setTipos] = useState<TipoTramitePublico[]>([]);
  useEffect(() => {
    void api<TipoTramitePublico[]>('/tipos-tramite')
      .then(setTipos)
      .catch((e: unknown) => {
        setError(mensaje(e));
      });
  }, []);
  useEffect(() => {
    let activo = true;
    const parametros = new URLSearchParams();
    if (estado) parametros.set('estado', estado);
    if (tipoCodigo) parametros.set('tipo', tipoCodigo);
    const query = parametros.size ? `?${parametros}` : '';
    void api<PaginaSolicitudes>(`/solicitudes/mias${query}`)
      .then((p) => {
        if (activo) setPagina(p);
      })
      .catch((e: unknown) => {
        if (activo) setError(mensaje(e));
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, [estado, tipoCodigo]);
  return (
    <>
      <div className="titulo-pagina">
        <div>
          <p className="kicker">MIS GESTIONES</p>
          <h1>Solicitudes</h1>
          <p>Consulta el estado de tus trámites y continúa los borradores pendientes.</p>
        </div>
        <a href="/nuevo-tramite" className="boton-principal compacto">
          + Nuevo trámite
        </a>
      </div>
      <div className="barra-filtro">
        <label>
          Estado
          <select
            value={estado}
            onChange={(e) => {
              setCargando(true);
              setEstado(e.target.value);
            }}
          >
            <option value="">Todos los estados</option>
            {Object.values(EstadoSolicitud).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Tipo de trámite
          <select
            value={tipoCodigo}
            onChange={(e) => {
              setCargando(true);
              setTipoCodigo(e.target.value);
            }}
          >
            <option value="">Todos los tipos</option>
            {tipos.map((item) => (
              <option key={item.codigo} value={item.codigo}>
                {item.nombre}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && <Aviso texto={error} />}
      {cargando ? (
        <Cargando />
      ) : pagina?.solicitudes.length ? (
        <ListaSolicitudes solicitudes={pagina.solicitudes} />
      ) : (
        <Vacio texto="No hay solicitudes para mostrar." />
      )}
    </>
  );
}

function DetalleSolicitud({ id }: { id: number }) {
  const { usuario } = useSesion();
  const [detalle, setDetalle] = useState<DetalleSolicitud | null>(null);
  const [error, setError] = useState('');
  const [eliminando, setEliminando] = useState(false);
  useEffect(() => {
    let activo = true;
    void api<DetalleSolicitud>(`/solicitudes/${id}`)
      .then((resultado) => {
        if (activo) setDetalle(resultado);
      })
      .catch((e: unknown) => {
        if (activo) setError(mensaje(e));
      });
    return () => {
      activo = false;
    };
  }, [id]);
  async function eliminar() {
    if (!window.confirm('¿Eliminar este borrador? Esta acción no se puede deshacer.')) return;
    setEliminando(true);
    try {
      await api(`/solicitudes/${id}`, json('DELETE'));
      window.location.href = '/solicitudes';
    } catch (e) {
      setError(mensaje(e));
      setEliminando(false);
    }
  }
  if (error) return <Aviso texto={error} />;
  if (!detalle) return <Cargando />;
  const editable =
    detalle.solicitante.id === usuario?.id &&
    (detalle.estado === 'BORRADOR' || detalle.estado === 'OBSERVADA');
  return (
    <>
      <div className="titulo-pagina">
        <div>
          <p className="kicker">{detalle.codigo}</p>
          <h1>{detalle.tipo.nombre}</h1>
          <p>Última actualización · {fecha(detalle.actualizadaEn)}</p>
        </div>
        <span className={`estado estado-${detalle.estado.toLowerCase()}`}>
          {detalle.estado.replaceAll('_', ' ')}
        </span>
      </div>
      <section className="perfil-card">
        <dl>
          <dt>Estado</dt>
          <dd>{detalle.estado.replaceAll('_', ' ')}</dd>
          <dt>Evento</dt>
          <dd>{detalle.evento?.titulo ?? 'Sin evento vinculado'}</dd>
          <dt>Solicitante</dt>
          <dd>
            {detalle.solicitante.nombres} {detalle.solicitante.apellidos}
          </dd>
          <dt>Docente responsable</dt>
          <dd>
            {detalle.docenteResponsable
              ? `${detalle.docenteResponsable.nombres} ${detalle.docenteResponsable.apellidos}`
              : 'No asignado'}
          </dd>
          <dt>Participantes</dt>
          <dd>
            {detalle.participantes
              .map((p) => `${p.usuario.nombres} ${p.usuario.apellidos} (${p.rol})`)
              .join(', ') || 'Sin participantes adicionales'}
          </dd>
          <dt>Monto solicitado</dt>
          <dd>{detalle.montoSolicitado ? `S/ ${detalle.montoSolicitado}` : 'No aplica'}</dd>
        </dl>
        <h3>Respuestas</h3>
        <dl>
          {detalle.tipo.esquemaCampos.map((campo) => (
            <Fragment key={campo.clave}>
              <dt>{campo.etiqueta}</dt>
              <dd>{valorCampo(detalle.datos[campo.clave]) || '—'}</dd>
            </Fragment>
          ))}
        </dl>
        <h3>Seguimiento</h3>
        {detalle.firmas.length ? (
          <ul className="seguimiento">
            {detalle.firmas.map((firma, indice) => (
              <li key={`${firma.paso}-${indice}`}>
                <strong>{firma.decision}</strong>
                <span>
                  {firma.aprobador
                    ? `${firma.aprobador.nombres} ${firma.aprobador.apellidos}`
                    : 'Sistema'}{' '}
                  · {fecha(firma.firmadaEn)}
                </span>
                {firma.comentario && <p>{firma.comentario}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="nota-form">Todavía no hay decisiones registradas.</p>
        )}
        <h3>Documentos</h3>
        <p>
          {detalle.documentos.length
            ? detalle.documentos.map((d) => `${d.tipo} #${d.id}`).join(' · ')
            : 'No hay documentos adjuntos.'}
        </p>
        <div className="acciones-detalle">
          {editable && (
            <a className="boton-secundario" href={`/nuevo-tramite?solicitud=${detalle.id}`}>
              Editar borrador
            </a>
          )}
          {editable && detalle.estado === 'BORRADOR' && (
            <button
              className="boton-secundario"
              disabled={eliminando}
              onClick={() => void eliminar()}
            >
              {eliminando ? 'Eliminando…' : 'Eliminar borrador'}
            </button>
          )}
        </div>
      </section>
    </>
  );
}

function ListaSolicitudes({ solicitudes }: { solicitudes: SolicitudResumen[] }) {
  return (
    <div className="tabla-contenedor">
      <table>
        <thead>
          <tr>
            <th scope="col">Trámite</th>
            <th scope="col">Código</th>
            <th scope="col">Estado</th>
            <th scope="col">Fecha</th>
            <th scope="col">Rol</th>
            <th scope="col">
              <span className="solo-lectores">Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {solicitudes.map((s) => (
            <tr key={s.id}>
              <td>
                <strong>{s.tipo.nombre}</strong>
                <small>{s.evento?.titulo ?? 'Sin evento vinculado'}</small>
              </td>
              <td>{s.codigo}</td>
              <td>
                <span className={`estado estado-${s.estado.toLowerCase()}`}>
                  {s.estado.replaceAll('_', ' ')}
                </span>
              </td>
              <td>{fecha(s.actualizadaEn)}</td>
              <td>{s.miRol === 'SOLICITANTE' ? 'Solicitante' : 'Participante'}</td>
              <td>
                <a href={`/solicitudes/${s.id}`}>Detalle →</a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NuevoTramite() {
  const [tipos, setTipos] = useState<TipoTramitePublico[]>([]);
  const [tipo, setTipo] = useState<TipoTramitePublico | null>(null);
  const [datos, setDatos] = useState<Record<string, unknown>>({});
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [guardado, setGuardado] = useState('');
  const [solicitudId, setSolicitudId] = useState<number | null>(null);
  const [eventoId, setEventoId] = useState('');
  const [docenteId, setDocenteId] = useState('');
  const [monto, setMonto] = useState('');
  useEffect(() => {
    const idExistente = new URLSearchParams(window.location.search).get('solicitud');
    void api<TipoTramitePublico[]>('/tipos-tramite')
      .then(async (catalogo) => {
        setTipos(catalogo);
        if (!idExistente) return;
        const borrador = await api<DetalleSolicitud>(`/solicitudes/${idExistente}`);
        setTipo(catalogo.find((item) => item.codigo === borrador.tipo.codigo) ?? null);
        setDatos(borrador.datos);
        setSolicitudId(borrador.id);
        setEventoId(borrador.evento ? String(borrador.evento.id) : '');
        setDocenteId(borrador.docenteResponsable ? String(borrador.docenteResponsable.id) : '');
        setMonto(borrador.montoSolicitado ?? '');
      })
      .catch((e: unknown) => {
        setError(mensaje(e));
      });
  }, []);
  const esquema = useMemo(
    () => (tipo ? construirEsquemaDatos(tipo.esquemaCampos, { parcial: true }) : null),
    [tipo],
  );
  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!tipo || !esquema) return;
    setError('');
    setGuardado('');
    const valido = esquema.safeParse(datos);
    if (!valido.success) {
      setError(valido.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(' · '));
      return;
    }
    setGuardando(true);
    const contenido = {
      ...(tipo.requiereEvento && eventoId ? { eventoId: Number(eventoId) } : {}),
      ...(docenteId ? { docenteResponsableId: Number(docenteId) } : {}),
      ...(monto ? { montoSolicitado: Number(monto) } : {}),
      datos: valido.data,
    };
    try {
      const resultado = solicitudId
        ? await api<DetalleSolicitud>(`/solicitudes/${solicitudId}`, json('PATCH', contenido))
        : await api<DetalleSolicitud>(
            '/solicitudes',
            json('POST', { tipo: tipo.codigo, ...contenido }),
          );
      setSolicitudId(resultado.id);
      setDatos(resultado.datos);
      setGuardado(`Borrador guardado · ${resultado.codigo}`);
    } catch (e) {
      setError(mensaje(e));
    } finally {
      setGuardando(false);
    }
  }
  return (
    <>
      <div className="titulo-pagina">
        <div>
          <p className="kicker">INICIA TU GESTIÓN</p>
          <h1>Nuevo trámite</h1>
          <p>Completa la información disponible; puedes guardar un borrador y continuar después.</p>
        </div>
      </div>
      <div className="form-card">
        <form className="formulario" onSubmit={(e) => void guardar(e)}>
          <label>
            Tipo de trámite
            <select
              required
              value={tipo?.codigo ?? ''}
              onChange={(e) => {
                const seleccionado = tipos.find((t) => t.codigo === e.target.value) ?? null;
                setTipo(seleccionado);
                setDatos({});
                setSolicitudId(null);
              }}
            >
              <option value="">Selecciona un trámite</option>
              {tipos.map((t) => (
                <option key={t.codigo} value={t.codigo}>
                  {t.nombre}
                </option>
              ))}
            </select>
          </label>
          {tipo && (
            <>
              <p className="descripcion-tipo">{tipo.descripcion}</p>
              {tipo.requiereEvento && (
                <label>
                  ID del evento
                  <input
                    type="number"
                    min="1"
                    value={eventoId}
                    onChange={(e) => {
                      setEventoId(e.target.value);
                    }}
                    required
                    placeholder="Selecciona desde la cartelera"
                  />
                  <small>
                    Usa el ID del evento que puedes ver en su ficha. El catálogo no incluye un
                    buscador de eventos todavía.
                  </small>
                </label>
              )}
              {tipo.pasos.some(
                (p) => p.rolAprobador === 'DOCENTE' || p.rolAprobador === 'TUTOR',
              ) && (
                <label>
                  ID del docente responsable
                  <input
                    type="number"
                    min="1"
                    value={docenteId}
                    onChange={(e) => {
                      setDocenteId(e.target.value);
                    }}
                    placeholder="ID de cuenta institucional"
                  />
                  <small>
                    El backend requiere un responsable con rol DOCENTE o TUTOR al enviar; los
                    endpoints para buscar personas no están implementados.
                  </small>
                </label>
              )}
              {tipo.permiteMonto && (
                <label>
                  Monto solicitado (PEN)
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={monto}
                    onChange={(e) => {
                      setMonto(e.target.value);
                    }}
                  />
                </label>
              )}
              <div className="campos-dinamicos">
                {tipo.esquemaCampos.map((campo) => (
                  <label key={campo.clave}>
                    {campo.etiqueta}
                    {campo.tipo === 'texto' ? (
                      <textarea
                        value={valorCampo(datos[campo.clave])}
                        onChange={(e) => {
                          setDatos({ ...datos, [campo.clave]: e.target.value });
                        }}
                        rows={3}
                      />
                    ) : campo.tipo === 'seleccion' ? (
                      <select
                        value={valorCampo(datos[campo.clave])}
                        onChange={(e) => {
                          setDatos({ ...datos, [campo.clave]: e.target.value });
                        }}
                      >
                        <option value="">Selecciona una opción</option>
                        {campo.opciones?.map((o) => (
                          <option key={o.valor} value={o.valor}>
                            {o.etiqueta}
                          </option>
                        ))}
                      </select>
                    ) : campo.tipo === 'booleano' ? (
                      <input
                        type="checkbox"
                        checked={Boolean(datos[campo.clave])}
                        onChange={(e) => {
                          setDatos({ ...datos, [campo.clave]: e.target.checked });
                        }}
                      />
                    ) : campo.tipo === 'archivo' ? (
                      <>
                        <input
                          type="number"
                          min="1"
                          value={valorCampo(datos[campo.clave])}
                          onChange={(e) => {
                            setDatos({
                              ...datos,
                              [campo.clave]: e.target.value === '' ? '' : Number(e.target.value),
                            });
                          }}
                          placeholder="ID de documento ya cargado"
                        />
                        <small>La carga de documentos no está implementada en la API.</small>
                      </>
                    ) : (
                      <input
                        type={campo.tipo === 'fecha' ? 'date' : 'number'}
                        value={valorCampo(datos[campo.clave])}
                        onChange={(e) => {
                          setDatos({
                            ...datos,
                            [campo.clave]:
                              campo.tipo === 'numero' && e.target.value !== ''
                                ? Number(e.target.value)
                                : e.target.value,
                          });
                        }}
                      />
                    )}
                  </label>
                ))}
              </div>
              <p className="nota-form">
                El borrador se valida con el esquema del trámite. El envío para aprobación aún no
                está disponible.
              </p>
              <button className="boton-principal" disabled={guardando}>
                {guardando
                  ? 'Guardando…'
                  : solicitudId
                    ? 'Actualizar borrador'
                    : 'Guardar borrador'}{' '}
                <span>→</span>
              </button>
            </>
          )}
          {error && <Aviso texto={error} />}
          {guardado && (
            <p className="exito" role="status">
              {guardado}
            </p>
          )}
        </form>
      </div>
    </>
  );
}

function Perfil() {
  const { usuario } = useSesion();
  if (!usuario) return null;
  return (
    <>
      <div className="titulo-pagina">
        <div>
          <p className="kicker">TU CUENTA</p>
          <h1>Mi perfil</h1>
          <p>Información asociada a tu cuenta institucional.</p>
        </div>
      </div>
      <section className="perfil-card">
        <div className="perfil-identidad">
          <div className="avatar avatar-grande">
            {usuario.nombres.slice(0, 1)}
            {usuario.apellidos.slice(0, 1)}
          </div>
          <div>
            <h2>{nombreCompleto(usuario)}</h2>
            <p>{usuario.email}</p>
          </div>
        </div>
        <dl>
          <dt>Correo institucional</dt>
          <dd>{usuario.email}</dd>
          <dt>Código de estudiante</dt>
          <dd>{usuario.codigoAlumno ?? 'No registrado'}</dd>
          <dt>Ciclo académico</dt>
          <dd>{usuario.ciclo ? `Ciclo ${usuario.ciclo}` : 'No registrado'}</dd>
          <dt>Teléfono</dt>
          <dd>{usuario.telefono ?? 'No registrado'}</dd>
          <dt>Roles vigentes</dt>
          <dd>
            {usuario.roles.length
              ? usuario.roles.map((r) => (
                  <span key={`${r.rol}-${r.vigenteDesde}`} className="etiqueta">
                    {r.rol}
                  </span>
                ))
              : 'Sin roles vigentes'}
          </dd>
        </dl>
      </section>
    </>
  );
}

function Institucional() {
  const { usuario } = useSesion();
  const roles = usuario?.roles.map((r) => r.rol).join(', ');
  return (
    <>
      <div className="titulo-pagina">
        <div>
          <p className="kicker">ESPACIO INSTITUCIONAL</p>
          <h1>Bandeja de trabajo</h1>
          <p>Roles vigentes: {roles || 'Sin roles vigentes'}</p>
        </div>
      </div>
      <Vacio texto="La bandeja de aprobaciones aún no está implementada en la API. Tus permisos vigentes se reconocen y esta sección queda preparada para la siguiente etapa." />
    </>
  );
}
