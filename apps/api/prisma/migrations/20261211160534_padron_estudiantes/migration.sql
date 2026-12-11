-- CreateEnum
CREATE TYPE "EstadoPadron" AS ENUM ('PENDIENTE', 'REGISTRADO', 'RETIRADO');

-- CreateEnum
CREATE TYPE "PropositoCodigo" AS ENUM ('REGISTRO', 'RECUPERACION');

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "intereses" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "tecnologias" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "padron_estudiantes" (
    "id" SERIAL NOT NULL,
    "apellido_paterno" VARCHAR(60) NOT NULL,
    "apellido_materno" VARCHAR(60),
    "nombres" VARCHAR(100) NOT NULL,
    "correo" VARCHAR(150) NOT NULL,
    "anio_ingreso" SMALLINT NOT NULL,
    "estado" "EstadoPadron" NOT NULL DEFAULT 'PENDIENTE',
    "usuario_id" INTEGER,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "padron_estudiantes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codigos_verificacion" (
    "id" SERIAL NOT NULL,
    "correo" VARCHAR(150) NOT NULL,
    "proposito" "PropositoCodigo" NOT NULL,
    "codigo_hash" CHAR(64) NOT NULL,
    "expira_en" TIMESTAMP(3) NOT NULL,
    "intentos" SMALLINT NOT NULL DEFAULT 0,
    "verificado_en" TIMESTAMP(3),
    "usado_en" TIMESTAMP(3),
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "codigos_verificacion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "padron_estudiantes_correo_key" ON "padron_estudiantes"("correo");

-- CreateIndex
CREATE UNIQUE INDEX "padron_estudiantes_usuario_id_key" ON "padron_estudiantes"("usuario_id");

-- CreateIndex
CREATE INDEX "padron_estudiantes_anio_ingreso_idx" ON "padron_estudiantes"("anio_ingreso");

-- CreateIndex
CREATE INDEX "padron_estudiantes_estado_idx" ON "padron_estudiantes"("estado");

-- CreateIndex
CREATE INDEX "codigos_verificacion_correo_proposito_creado_en_idx" ON "codigos_verificacion"("correo", "proposito", "creado_en");

-- AddForeignKey
ALTER TABLE "padron_estudiantes" ADD CONSTRAINT "padron_estudiantes_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Reglas que el esquema de Prisma no expresa.
ALTER TABLE "padron_estudiantes"
  ADD CONSTRAINT padron_correo_minusculas CHECK (correo = lower(correo)),
  ADD CONSTRAINT padron_anio_ingreso_valido CHECK (anio_ingreso BETWEEN 1960 AND 2100),
  ADD CONSTRAINT padron_registrado_con_cuenta
    CHECK ((estado = 'REGISTRADO') = (usuario_id IS NOT NULL) OR estado = 'RETIRADO');
ALTER TABLE "codigos_verificacion"
  ADD CONSTRAINT codigos_correo_minusculas CHECK (correo = lower(correo)),
  ADD CONSTRAINT codigos_intentos_validos CHECK (intentos BETWEEN 0 AND 5);

-- Auditoria: las dos tablas nuevas llevan su trigger. El HMAC de los codigos nunca llega a
-- la auditoria: se agrega a las columnas sensibles que la funcion quita de las instantaneas.
CREATE OR REPLACE FUNCTION registrar_auditoria() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  -- Columnas que nunca deben llegar a la auditoria.
  sensibles CONSTANT text[] := ARRAY['password_hash', 'codigo_hash'];
  antes   jsonb;
  despues jsonb;
  fila    jsonb;
  clave   text;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    antes := to_jsonb(OLD) - sensibles;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    despues := to_jsonb(NEW) - sensibles;
  END IF;
  fila := COALESCE(despues, antes);

  SELECT string_agg(fila ->> columna, ':' ORDER BY posicion)
    INTO clave
    FROM unnest(TG_ARGV) WITH ORDINALITY AS pk(columna, posicion);

  INSERT INTO "auditoria" (usuario_id, accion, entidad, entidad_id, antes, despues, ip)
  VALUES (
    NULLIF(current_setting('convoca.usuario_id', true), '')::integer,
    CASE TG_OP WHEN 'INSERT' THEN 'CREAR' WHEN 'UPDATE' THEN 'ACTUALIZAR' ELSE 'ELIMINAR' END,
    TG_TABLE_NAME,
    clave,
    antes,
    despues,
    NULLIF(current_setting('convoca.ip', true), '')
  );
  RETURN NULL;
END;
$$;

CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "padron_estudiantes"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "codigos_verificacion"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
