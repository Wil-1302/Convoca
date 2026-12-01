-- Al enviar, el docente responsable debe tener vigente el rol DOCENTE o TUTOR (en la
-- fecha de Lima). Basta con uno de los dos, sea cual sea el paso de la cadena: el
-- responsable firma los pasos TUTOR y DOCENTE (ver esAprobadorDeSolicitud).
--
-- Se revisa solo al enviar (al salir de BORRADOR) o si cambia el responsable de una
-- solicitud ya enviada; que el rol venza despues no bloquea el resto del tramite.
--
-- Excepcion futura: en la justificacion de inasistencia el docente saldra del curso de
-- la clase perdida, no de una eleccion del estudiante; sigue teniendo rol DOCENTE, asi
-- que esta regla le aplica igual.

CREATE OR REPLACE FUNCTION exigir_docente_responsable() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  hoy date := (now() AT TIME ZONE 'America/Lima')::date;
BEGIN
  IF NEW.estado = 'BORRADOR' THEN
    RETURN NEW;
  END IF;
  -- Solo al enviar o al cambiar de responsable.
  IF TG_OP = 'UPDATE'
     AND OLD.estado <> 'BORRADOR'
     AND NEW.docente_responsable_id IS NOT DISTINCT FROM OLD.docente_responsable_id THEN
    RETURN NEW;
  END IF;

  IF NEW.docente_responsable_id IS NULL THEN
    IF EXISTS (
      SELECT 1 FROM "pasos_aprobacion"
      WHERE tipo_tramite_id = NEW.tipo_tramite_id AND rol_aprobador IN ('TUTOR', 'DOCENTE')
    ) THEN
      RAISE EXCEPTION 'La solicitud % requiere docente responsable para salir de BORRADOR', NEW.codigo
        USING ERRCODE = 'integrity_constraint_violation',
              HINT = 'Su cadena de aprobacion tiene un paso TUTOR o DOCENTE.';
    END IF;
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM "roles_usuario"
    WHERE usuario_id = NEW.docente_responsable_id
      AND rol IN ('DOCENTE', 'TUTOR')
      AND vigente_desde <= hoy
      AND (vigente_hasta IS NULL OR vigente_hasta >= hoy)
  ) THEN
    RAISE EXCEPTION 'El docente responsable de la solicitud % no tiene rol DOCENTE o TUTOR vigente', NEW.codigo
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;
