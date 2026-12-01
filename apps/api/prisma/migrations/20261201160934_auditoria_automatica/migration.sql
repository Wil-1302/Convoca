-- Auditoria automatica de toda escritura (ver docs/modelo-datos.md, "Auditoria").
--
-- Un trigger AFTER ... FOR EACH ROW en cada tabla del dominio inserta una fila en
-- "auditoria" dentro de la MISMA transaccion que el cambio: no puede haber un cambio
-- confirmado sin su registro, ni un registro de un cambio que se deshizo. Cubre
-- escrituras anidadas de Prisma, operaciones masivas y SQL manual.
--
-- Quien y desde donde: la API fija, en cada transaccion de escritura, las variables
-- locales convoca.usuario_id y convoca.ip (src/lib/prisma.ts, a partir del contexto
-- que arma middleware/audit.ts). Sin contexto (semilla, worker, psql) quedan NULL:
-- "accion del sistema".
--
-- Nunca se guardan contrasenas ni tokens: se quita password_hash de las instantaneas
-- y la tabla tokens_refresh no tiene trigger. Tampoco "auditoria" (se auditaria a si
-- misma). Una tabla nueva debe recibir su trigger en su migracion; un test verifica
-- que ninguna quede fuera.
--
-- Los argumentos del trigger son las columnas de la clave primaria; entidad_id las
-- une con ':' para soportar claves compuestas.

CREATE FUNCTION registrar_auditoria() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  -- Columnas que nunca deben llegar a la auditoria.
  sensibles CONSTANT text[] := ARRAY['password_hash'];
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

CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "usuarios"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "roles_usuario"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('usuario_id', 'rol', 'vigente_desde');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "cursos"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "horarios"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "matriculas"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "eventos"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "etiquetas"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "evento_etiquetas"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('evento_id', 'etiqueta_id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "inscripciones"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "equipos"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "equipo_miembros"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('equipo_id', 'usuario_id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "postulaciones"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "fuentes_externas"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "tipos_tramite"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "pasos_aprobacion"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "solicitudes"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "participantes"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('solicitud_id', 'usuario_id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "aprobaciones"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "clases_afectadas"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "presupuestos"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "plantillas"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "documentos"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "reportes"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "constancias"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "notificaciones"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "suscripciones"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
