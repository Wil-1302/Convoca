-- Corrige exigir_docente_responsable(): con ERRCODE not_null_violation Prisma convierte
-- el error en un P2011 generico y se pierde el mensaje. integrity_constraint_violation
-- (el mismo de los triggers de solo insercion) conserva el mensaje del RAISE.

CREATE OR REPLACE FUNCTION exigir_docente_responsable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.estado = 'BORRADOR' OR NEW.docente_responsable_id IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE'
     AND NEW.estado IS NOT DISTINCT FROM OLD.estado
     AND NEW.docente_responsable_id IS NOT DISTINCT FROM OLD.docente_responsable_id THEN
    RETURN NEW;
  END IF;
  IF EXISTS (
    SELECT 1 FROM "pasos_aprobacion"
    WHERE tipo_tramite_id = NEW.tipo_tramite_id AND rol_aprobador IN ('TUTOR', 'DOCENTE')
  ) THEN
    RAISE EXCEPTION 'La solicitud % requiere docente responsable para salir de BORRADOR', NEW.codigo
      USING ERRCODE = 'integrity_constraint_violation',
            HINT = 'Su cadena de aprobacion tiene un paso TUTOR o DOCENTE.';
  END IF;
  RETURN NEW;
END;
$$;
