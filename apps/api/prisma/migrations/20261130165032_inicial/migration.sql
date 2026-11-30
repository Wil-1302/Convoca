-- CreateEnum
CREATE TYPE "RolUsuario" AS ENUM ('ESTUDIANTE', 'PROMOTOR', 'DOCENTE', 'TUTOR', 'DIRECTOR', 'DECANO', 'SECRETARIA', 'ADMIN');

-- CreateEnum
CREATE TYPE "TipoEvento" AS ENUM ('HACKATON', 'CONGRESO', 'CONCURSO', 'BECA', 'TALLER', 'FERIA', 'OTRO');

-- CreateEnum
CREATE TYPE "ModalidadEvento" AS ENUM ('PRESENCIAL', 'VIRTUAL', 'HIBRIDO');

-- CreateEnum
CREATE TYPE "EstadoEvento" AS ENUM ('BORRADOR', 'PENDIENTE', 'VERIFICADO', 'RECHAZADO', 'ARCHIVADO');

-- CreateEnum
CREATE TYPE "EstadoSolicitud" AS ENUM ('BORRADOR', 'ENVIADA', 'EN_REVISION', 'OBSERVADA', 'RECHAZADA', 'APROBADA', 'EN_CURSO', 'CERRADA');

-- CreateEnum
CREATE TYPE "Decision" AS ENUM ('APROBADA', 'OBSERVADA', 'RECHAZADA');

-- CreateEnum
CREATE TYPE "Canal" AS ENUM ('PUSH', 'CORREO', 'TELEGRAM');

-- CreateEnum
CREATE TYPE "EstadoMatricula" AS ENUM ('ACTIVA', 'RETIRADA');

-- CreateEnum
CREATE TYPE "EstadoInscripcion" AS ENUM ('PENDIENTE', 'CONFIRMADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "EstadoEquipo" AS ENUM ('FORMANDO', 'COMPLETO', 'INSCRITO', 'DISUELTO');

-- CreateEnum
CREATE TYPE "EstadoMiembro" AS ENUM ('ACTIVO', 'RETIRADO');

-- CreateEnum
CREATE TYPE "EstadoPostulacion" AS ENUM ('PENDIENTE', 'ACEPTADA', 'RECHAZADA', 'RETIRADA');

-- CreateEnum
CREATE TYPE "TipoFuente" AS ENUM ('API', 'RSS', 'HTML');

-- CreateEnum
CREATE TYPE "RolParticipante" AS ENUM ('RESPONSABLE', 'INTEGRANTE', 'DOCENTE_ACOMPANANTE');

-- CreateEnum
CREATE TYPE "EstadoNotificacionClase" AS ENUM ('PENDIENTE', 'ENVIADA', 'FALLIDA');

-- CreateEnum
CREATE TYPE "TipoDocumento" AS ENUM ('GENERADO', 'ADJUNTO');

-- CreateEnum
CREATE TYPE "ResultadoEvento" AS ENUM ('PARTICIPO', 'FINALISTA', 'GANADOR', 'NO_ASISTIO');

-- CreateEnum
CREATE TYPE "TipoSuscripcion" AS ENUM ('TIPO_EVENTO', 'ETIQUETA', 'ORGANIZADOR');

-- CreateTable
CREATE TABLE "usuarios" (
    "id" SERIAL NOT NULL,
    "codigo_alumno" VARCHAR(20),
    "nombres" VARCHAR(100) NOT NULL,
    "apellidos" VARCHAR(100) NOT NULL,
    "email" VARCHAR(150) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "telefono" VARCHAR(20),
    "ciclo" SMALLINT,
    "foto_url" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles_usuario" (
    "usuario_id" INTEGER NOT NULL,
    "rol" "RolUsuario" NOT NULL,
    "vigente_desde" DATE NOT NULL,
    "vigente_hasta" DATE,

    CONSTRAINT "roles_usuario_pkey" PRIMARY KEY ("usuario_id","rol","vigente_desde")
);

-- CreateTable
CREATE TABLE "cursos" (
    "id" SERIAL NOT NULL,
    "codigo" VARCHAR(20) NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "ciclo" SMALLINT NOT NULL,
    "creditos" SMALLINT NOT NULL,
    "docente_id" INTEGER NOT NULL,
    "periodo" VARCHAR(10) NOT NULL,

    CONSTRAINT "cursos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "horarios" (
    "id" SERIAL NOT NULL,
    "curso_id" INTEGER NOT NULL,
    "dia_semana" SMALLINT NOT NULL,
    "hora_inicio" TIME(0) NOT NULL,
    "hora_fin" TIME(0) NOT NULL,
    "aula" VARCHAR(50) NOT NULL,

    CONSTRAINT "horarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matriculas" (
    "id" SERIAL NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "curso_id" INTEGER NOT NULL,
    "periodo" VARCHAR(10) NOT NULL,
    "estado" "EstadoMatricula" NOT NULL DEFAULT 'ACTIVA',

    CONSTRAINT "matriculas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "eventos" (
    "id" SERIAL NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "tipo" "TipoEvento" NOT NULL,
    "descripcion" TEXT NOT NULL,
    "organizador" VARCHAR(200) NOT NULL,
    "modalidad" "ModalidadEvento" NOT NULL,
    "sede" VARCHAR(200),
    "ciudad" VARCHAR(100),
    "pais" VARCHAR(100) NOT NULL DEFAULT 'Peru',
    "fecha_inicio" TIMESTAMP(3) NOT NULL,
    "fecha_fin" TIMESTAMP(3) NOT NULL,
    "inscripcion_cierra" TIMESTAMP(3),
    "costo" DECIMAL(10,2),
    "moneda" CHAR(3) NOT NULL DEFAULT 'PEN',
    "url_oficial" TEXT,
    "afiche_url" TEXT,
    "otorga_certificado" BOOLEAN NOT NULL DEFAULT false,
    "premio" VARCHAR(300),
    "requiere_viaje" BOOLEAN NOT NULL DEFAULT false,
    "estado" "EstadoEvento" NOT NULL DEFAULT 'BORRADOR',
    "verificado_por_id" INTEGER,
    "fuente_id" INTEGER,
    "fuente_externa_ref" VARCHAR(200),
    "creado_por_id" INTEGER,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "eventos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "etiquetas" (
    "id" SERIAL NOT NULL,
    "nombre" VARCHAR(50) NOT NULL,
    "color" CHAR(7),

    CONSTRAINT "etiquetas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evento_etiquetas" (
    "evento_id" INTEGER NOT NULL,
    "etiqueta_id" INTEGER NOT NULL,

    CONSTRAINT "evento_etiquetas_pkey" PRIMARY KEY ("evento_id","etiqueta_id")
);

-- CreateTable
CREATE TABLE "inscripciones" (
    "id" SERIAL NOT NULL,
    "evento_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "equipo_id" INTEGER,
    "estado" "EstadoInscripcion" NOT NULL DEFAULT 'PENDIENTE',
    "creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inscripciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipos" (
    "id" SERIAL NOT NULL,
    "evento_id" INTEGER NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "lider_id" INTEGER NOT NULL,
    "cupo" SMALLINT NOT NULL,
    "abierto" BOOLEAN NOT NULL DEFAULT true,
    "estado" "EstadoEquipo" NOT NULL DEFAULT 'FORMANDO',

    CONSTRAINT "equipos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipo_miembros" (
    "equipo_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "rol_tecnico" VARCHAR(50),
    "estado" "EstadoMiembro" NOT NULL DEFAULT 'ACTIVO',
    "unido_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "equipo_miembros_pkey" PRIMARY KEY ("equipo_id","usuario_id")
);

-- CreateTable
CREATE TABLE "postulaciones" (
    "id" SERIAL NOT NULL,
    "equipo_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "mensaje" TEXT,
    "estado" "EstadoPostulacion" NOT NULL DEFAULT 'PENDIENTE',
    "creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "postulaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fuentes_externas" (
    "id" SERIAL NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "tipo" "TipoFuente" NOT NULL,
    "url" TEXT NOT NULL,
    "config" JSONB NOT NULL DEFAULT '{}',
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "ultima_corrida" TIMESTAMP(3),

    CONSTRAINT "fuentes_externas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tipos_tramite" (
    "id" SERIAL NOT NULL,
    "codigo" VARCHAR(40) NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "descripcion" TEXT NOT NULL,
    "esquema_campos" JSONB NOT NULL,
    "requiere_evento" BOOLEAN NOT NULL DEFAULT false,
    "es_grupal" BOOLEAN NOT NULL DEFAULT false,
    "permite_monto" BOOLEAN NOT NULL DEFAULT false,
    "genera_constancia" BOOLEAN NOT NULL DEFAULT false,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tipos_tramite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pasos_aprobacion" (
    "id" SERIAL NOT NULL,
    "tipo_tramite_id" INTEGER NOT NULL,
    "orden" SMALLINT NOT NULL,
    "rol_aprobador" "RolUsuario" NOT NULL,
    "obligatorio" BOOLEAN NOT NULL DEFAULT true,
    "dias_limite" SMALLINT,

    CONSTRAINT "pasos_aprobacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "solicitudes" (
    "id" SERIAL NOT NULL,
    "codigo" VARCHAR(30) NOT NULL,
    "tipo_tramite_id" INTEGER NOT NULL,
    "evento_id" INTEGER,
    "solicitante_id" INTEGER NOT NULL,
    "datos" JSONB NOT NULL DEFAULT '{}',
    "estado" "EstadoSolicitud" NOT NULL DEFAULT 'BORRADOR',
    "paso_actual" SMALLINT,
    "monto_solicitado" DECIMAL(10,2),
    "monto_aprobado" DECIMAL(10,2),
    "enviada_en" TIMESTAMP(3),
    "cerrada_en" TIMESTAMP(3),
    "creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizada_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "solicitudes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "participantes" (
    "solicitud_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "rol" "RolParticipante" NOT NULL DEFAULT 'INTEGRANTE',
    "confirmado" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "participantes_pkey" PRIMARY KEY ("solicitud_id","usuario_id")
);

-- CreateTable
CREATE TABLE "aprobaciones" (
    "id" SERIAL NOT NULL,
    "solicitud_id" INTEGER NOT NULL,
    "paso" SMALLINT NOT NULL,
    "aprobador_id" INTEGER NOT NULL,
    "decision" "Decision" NOT NULL,
    "comentario" TEXT,
    "firmada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "hash_firma" VARCHAR(128) NOT NULL,

    CONSTRAINT "aprobaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clases_afectadas" (
    "id" SERIAL NOT NULL,
    "solicitud_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "curso_id" INTEGER NOT NULL,
    "docente_id" INTEGER NOT NULL,
    "fecha" DATE NOT NULL,
    "hora_inicio" TIME(0) NOT NULL,
    "estado_notificacion" "EstadoNotificacionClase" NOT NULL DEFAULT 'PENDIENTE',

    CONSTRAINT "clases_afectadas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "presupuestos" (
    "id" SERIAL NOT NULL,
    "periodo" VARCHAR(10) NOT NULL,
    "monto_total" DECIMAL(12,2) NOT NULL,
    "monto_comprometido" DECIMAL(12,2) NOT NULL DEFAULT 0,

    CONSTRAINT "presupuestos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plantillas" (
    "id" SERIAL NOT NULL,
    "tipo_tramite_id" INTEGER NOT NULL,
    "codigo" VARCHAR(40) NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "cuerpo_html" TEXT NOT NULL,
    "orden" SMALLINT NOT NULL DEFAULT 1,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plantillas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documentos" (
    "id" SERIAL NOT NULL,
    "solicitud_id" INTEGER NOT NULL,
    "plantilla_id" INTEGER,
    "tipo" "TipoDocumento" NOT NULL,
    "archivo_url" TEXT NOT NULL,
    "hash" VARCHAR(128) NOT NULL,
    "generado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reportes" (
    "id" SERIAL NOT NULL,
    "solicitud_id" INTEGER NOT NULL,
    "resumen" TEXT NOT NULL,
    "resultado" "ResultadoEvento" NOT NULL,
    "certificado_url" TEXT,
    "calificacion_evento" SMALLINT,
    "enviado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reportes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "constancias" (
    "id" SERIAL NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "solicitud_id" INTEGER NOT NULL,
    "codigo_verificacion" VARCHAR(40) NOT NULL,
    "hash" VARCHAR(128) NOT NULL,
    "archivo_url" TEXT NOT NULL,
    "emitida_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "constancias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notificaciones" (
    "id" SERIAL NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "canal" "Canal" NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "cuerpo" TEXT NOT NULL,
    "enlace" TEXT,
    "leida" BOOLEAN NOT NULL DEFAULT false,
    "creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "enviada_en" TIMESTAMP(3),

    CONSTRAINT "notificaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suscripciones" (
    "id" SERIAL NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "tipo" "TipoSuscripcion" NOT NULL,
    "valor" VARCHAR(100) NOT NULL,
    "canal" "Canal" NOT NULL,

    CONSTRAINT "suscripciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auditoria" (
    "id" BIGSERIAL NOT NULL,
    "usuario_id" INTEGER,
    "accion" VARCHAR(50) NOT NULL,
    "entidad" VARCHAR(50) NOT NULL,
    "entidad_id" VARCHAR(50) NOT NULL,
    "antes" JSONB,
    "despues" JSONB,
    "ip" VARCHAR(45),
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_codigo_alumno_key" ON "usuarios"("codigo_alumno");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_email_key" ON "usuarios"("email");

-- CreateIndex
CREATE INDEX "roles_usuario_rol_idx" ON "roles_usuario"("rol");

-- CreateIndex
CREATE INDEX "cursos_docente_id_idx" ON "cursos"("docente_id");

-- CreateIndex
CREATE UNIQUE INDEX "cursos_codigo_periodo_key" ON "cursos"("codigo", "periodo");

-- CreateIndex
CREATE UNIQUE INDEX "horarios_curso_id_dia_semana_hora_inicio_key" ON "horarios"("curso_id", "dia_semana", "hora_inicio");

-- CreateIndex
CREATE INDEX "matriculas_curso_id_idx" ON "matriculas"("curso_id");

-- CreateIndex
CREATE UNIQUE INDEX "matriculas_usuario_id_curso_id_periodo_key" ON "matriculas"("usuario_id", "curso_id", "periodo");

-- CreateIndex
CREATE INDEX "eventos_estado_fecha_inicio_idx" ON "eventos"("estado", "fecha_inicio");

-- CreateIndex
CREATE INDEX "eventos_tipo_idx" ON "eventos"("tipo");

-- CreateIndex
CREATE UNIQUE INDEX "eventos_fuente_id_fuente_externa_ref_key" ON "eventos"("fuente_id", "fuente_externa_ref");

-- CreateIndex
CREATE UNIQUE INDEX "etiquetas_nombre_key" ON "etiquetas"("nombre");

-- CreateIndex
CREATE INDEX "evento_etiquetas_etiqueta_id_idx" ON "evento_etiquetas"("etiqueta_id");

-- CreateIndex
CREATE INDEX "inscripciones_usuario_id_idx" ON "inscripciones"("usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "inscripciones_evento_id_usuario_id_key" ON "inscripciones"("evento_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "equipos_evento_id_nombre_key" ON "equipos"("evento_id", "nombre");

-- CreateIndex
CREATE INDEX "equipo_miembros_usuario_id_idx" ON "equipo_miembros"("usuario_id");

-- CreateIndex
CREATE INDEX "postulaciones_equipo_id_estado_idx" ON "postulaciones"("equipo_id", "estado");

-- CreateIndex
CREATE INDEX "postulaciones_usuario_id_idx" ON "postulaciones"("usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "fuentes_externas_nombre_key" ON "fuentes_externas"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "tipos_tramite_codigo_key" ON "tipos_tramite"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "pasos_aprobacion_tipo_tramite_id_orden_key" ON "pasos_aprobacion"("tipo_tramite_id", "orden");

-- CreateIndex
CREATE UNIQUE INDEX "solicitudes_codigo_key" ON "solicitudes"("codigo");

-- CreateIndex
CREATE INDEX "solicitudes_estado_idx" ON "solicitudes"("estado");

-- CreateIndex
CREATE INDEX "solicitudes_solicitante_id_idx" ON "solicitudes"("solicitante_id");

-- CreateIndex
CREATE INDEX "solicitudes_tipo_tramite_id_idx" ON "solicitudes"("tipo_tramite_id");

-- CreateIndex
CREATE INDEX "solicitudes_evento_id_idx" ON "solicitudes"("evento_id");

-- CreateIndex
CREATE INDEX "participantes_usuario_id_idx" ON "participantes"("usuario_id");

-- CreateIndex
CREATE INDEX "aprobaciones_solicitud_id_paso_idx" ON "aprobaciones"("solicitud_id", "paso");

-- CreateIndex
CREATE INDEX "aprobaciones_aprobador_id_idx" ON "aprobaciones"("aprobador_id");

-- CreateIndex
CREATE INDEX "clases_afectadas_docente_id_fecha_idx" ON "clases_afectadas"("docente_id", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "clases_afectadas_solicitud_id_usuario_id_curso_id_fecha_hor_key" ON "clases_afectadas"("solicitud_id", "usuario_id", "curso_id", "fecha", "hora_inicio");

-- CreateIndex
CREATE UNIQUE INDEX "presupuestos_periodo_key" ON "presupuestos"("periodo");

-- CreateIndex
CREATE UNIQUE INDEX "plantillas_tipo_tramite_id_codigo_key" ON "plantillas"("tipo_tramite_id", "codigo");

-- CreateIndex
CREATE INDEX "documentos_solicitud_id_idx" ON "documentos"("solicitud_id");

-- CreateIndex
CREATE UNIQUE INDEX "reportes_solicitud_id_key" ON "reportes"("solicitud_id");

-- CreateIndex
CREATE UNIQUE INDEX "constancias_codigo_verificacion_key" ON "constancias"("codigo_verificacion");

-- CreateIndex
CREATE INDEX "constancias_usuario_id_idx" ON "constancias"("usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "constancias_solicitud_id_usuario_id_key" ON "constancias"("solicitud_id", "usuario_id");

-- CreateIndex
CREATE INDEX "notificaciones_usuario_id_leida_idx" ON "notificaciones"("usuario_id", "leida");

-- CreateIndex
CREATE INDEX "suscripciones_tipo_valor_idx" ON "suscripciones"("tipo", "valor");

-- CreateIndex
CREATE UNIQUE INDEX "suscripciones_usuario_id_tipo_valor_canal_key" ON "suscripciones"("usuario_id", "tipo", "valor", "canal");

-- CreateIndex
CREATE INDEX "auditoria_entidad_entidad_id_idx" ON "auditoria"("entidad", "entidad_id");

-- CreateIndex
CREATE INDEX "auditoria_usuario_id_idx" ON "auditoria"("usuario_id");

-- CreateIndex
CREATE INDEX "auditoria_creado_en_idx" ON "auditoria"("creado_en");

-- AddForeignKey
ALTER TABLE "roles_usuario" ADD CONSTRAINT "roles_usuario_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cursos" ADD CONSTRAINT "cursos_docente_id_fkey" FOREIGN KEY ("docente_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "horarios" ADD CONSTRAINT "horarios_curso_id_fkey" FOREIGN KEY ("curso_id") REFERENCES "cursos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matriculas" ADD CONSTRAINT "matriculas_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matriculas" ADD CONSTRAINT "matriculas_curso_id_fkey" FOREIGN KEY ("curso_id") REFERENCES "cursos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eventos" ADD CONSTRAINT "eventos_verificado_por_id_fkey" FOREIGN KEY ("verificado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eventos" ADD CONSTRAINT "eventos_fuente_id_fkey" FOREIGN KEY ("fuente_id") REFERENCES "fuentes_externas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eventos" ADD CONSTRAINT "eventos_creado_por_id_fkey" FOREIGN KEY ("creado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evento_etiquetas" ADD CONSTRAINT "evento_etiquetas_evento_id_fkey" FOREIGN KEY ("evento_id") REFERENCES "eventos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evento_etiquetas" ADD CONSTRAINT "evento_etiquetas_etiqueta_id_fkey" FOREIGN KEY ("etiqueta_id") REFERENCES "etiquetas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inscripciones" ADD CONSTRAINT "inscripciones_evento_id_fkey" FOREIGN KEY ("evento_id") REFERENCES "eventos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inscripciones" ADD CONSTRAINT "inscripciones_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inscripciones" ADD CONSTRAINT "inscripciones_equipo_id_fkey" FOREIGN KEY ("equipo_id") REFERENCES "equipos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipos" ADD CONSTRAINT "equipos_evento_id_fkey" FOREIGN KEY ("evento_id") REFERENCES "eventos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipos" ADD CONSTRAINT "equipos_lider_id_fkey" FOREIGN KEY ("lider_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipo_miembros" ADD CONSTRAINT "equipo_miembros_equipo_id_fkey" FOREIGN KEY ("equipo_id") REFERENCES "equipos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipo_miembros" ADD CONSTRAINT "equipo_miembros_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "postulaciones" ADD CONSTRAINT "postulaciones_equipo_id_fkey" FOREIGN KEY ("equipo_id") REFERENCES "equipos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "postulaciones" ADD CONSTRAINT "postulaciones_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pasos_aprobacion" ADD CONSTRAINT "pasos_aprobacion_tipo_tramite_id_fkey" FOREIGN KEY ("tipo_tramite_id") REFERENCES "tipos_tramite"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes" ADD CONSTRAINT "solicitudes_tipo_tramite_id_fkey" FOREIGN KEY ("tipo_tramite_id") REFERENCES "tipos_tramite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes" ADD CONSTRAINT "solicitudes_evento_id_fkey" FOREIGN KEY ("evento_id") REFERENCES "eventos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes" ADD CONSTRAINT "solicitudes_solicitante_id_fkey" FOREIGN KEY ("solicitante_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participantes" ADD CONSTRAINT "participantes_solicitud_id_fkey" FOREIGN KEY ("solicitud_id") REFERENCES "solicitudes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participantes" ADD CONSTRAINT "participantes_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aprobaciones" ADD CONSTRAINT "aprobaciones_solicitud_id_fkey" FOREIGN KEY ("solicitud_id") REFERENCES "solicitudes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aprobaciones" ADD CONSTRAINT "aprobaciones_aprobador_id_fkey" FOREIGN KEY ("aprobador_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clases_afectadas" ADD CONSTRAINT "clases_afectadas_solicitud_id_fkey" FOREIGN KEY ("solicitud_id") REFERENCES "solicitudes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clases_afectadas" ADD CONSTRAINT "clases_afectadas_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clases_afectadas" ADD CONSTRAINT "clases_afectadas_curso_id_fkey" FOREIGN KEY ("curso_id") REFERENCES "cursos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clases_afectadas" ADD CONSTRAINT "clases_afectadas_docente_id_fkey" FOREIGN KEY ("docente_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plantillas" ADD CONSTRAINT "plantillas_tipo_tramite_id_fkey" FOREIGN KEY ("tipo_tramite_id") REFERENCES "tipos_tramite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_solicitud_id_fkey" FOREIGN KEY ("solicitud_id") REFERENCES "solicitudes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_plantilla_id_fkey" FOREIGN KEY ("plantilla_id") REFERENCES "plantillas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reportes" ADD CONSTRAINT "reportes_solicitud_id_fkey" FOREIGN KEY ("solicitud_id") REFERENCES "solicitudes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "constancias" ADD CONSTRAINT "constancias_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "constancias" ADD CONSTRAINT "constancias_solicitud_id_fkey" FOREIGN KEY ("solicitud_id") REFERENCES "solicitudes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suscripciones" ADD CONSTRAINT "suscripciones_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
