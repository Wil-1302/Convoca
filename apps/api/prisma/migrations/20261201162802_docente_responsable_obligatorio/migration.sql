-- solicitudes.docente_responsable_id es opcional mientras la solicitud es BORRADOR y
-- obligatorio desde el envio si la cadena de su tipo de tramite tiene un paso TUTOR o
-- DOCENTE: esos pasos los firma ese docente, no cualquiera con el rol.
--
-- El modulo de solicitudes debe validarlo antes con un mensaje claro; este trigger es
-- la garantia en la base. Solo revisa cuando cambian el estado o el docente, para no
-- bloquear otras ediciones de una solicitud ya enviada si su cadena cambio despues.

CREATE FUNCTION exigir_docente_responsable() RETURNS trigger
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
      USING ERRCODE = 'not_null_violation',
            HINT = 'Su cadena de aprobacion tiene un paso TUTOR o DOCENTE.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER solicitudes_docente_responsable
  BEFORE INSERT OR UPDATE ON "solicitudes"
  FOR EACH ROW EXECUTE FUNCTION exigir_docente_responsable();
