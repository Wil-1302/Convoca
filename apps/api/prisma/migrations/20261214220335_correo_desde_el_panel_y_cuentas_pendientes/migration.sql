-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "pendiente_aprobacion" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "configuracion" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "smtp_host" TEXT,
    "smtp_puerto" INTEGER,
    "smtp_seguro" BOOLEAN NOT NULL DEFAULT false,
    "smtp_usuario" TEXT,
    "smtp_password_cifrada" TEXT,
    "smtp_remitente" TEXT,
    "correo_probado_en" TIMESTAMP(3),
    "contacto_agregador" TEXT,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "configuracion_pkey" PRIMARY KEY ("id")
);

-- Una sola fila de configuracion.
ALTER TABLE "configuracion" ADD CONSTRAINT configuracion_una_fila CHECK (id = 1);
-- Una cuenta pendiente de aprobacion no puede estar activa.
ALTER TABLE "usuarios" ADD CONSTRAINT usuarios_pendiente_inactiva
  CHECK (NOT pendiente_aprobacion OR NOT activo);

-- Auditoria: la contrasena SMTP (aunque vaya cifrada) nunca llega a las instantaneas.
CREATE OR REPLACE FUNCTION registrar_auditoria() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  -- Columnas que nunca deben llegar a la auditoria.
  sensibles CONSTANT text[] := ARRAY['password_hash', 'codigo_hash', 'smtp_password_cifrada'];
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

CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "configuracion"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
