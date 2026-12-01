-- aprobaciones y auditoria son tablas de SOLO INSERCION (ver docs/modelo-datos.md).
-- Este trigger lo garantiza en la base, aunque el codigo de la aplicacion se equivoque
-- o alguien ejecute SQL a mano: cualquier UPDATE o DELETE se rechaza.
--
-- Es a nivel de sentencia (FOR EACH STATEMENT), asi que tambien se rechaza un UPDATE
-- o DELETE que no afecte ninguna fila. TRUNCATE no esta cubierto: para impedirlo en
-- produccion, el usuario de la aplicacion no debe tener el privilegio TRUNCATE.

CREATE FUNCTION rechazar_modificacion_solo_insercion() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'La tabla "%" es de solo insercion: % no permitido', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'integrity_constraint_violation',
          HINT = 'Registra una fila nueva en lugar de modificar o borrar una existente.';
END;
$$;

CREATE TRIGGER aprobaciones_solo_insercion
  BEFORE UPDATE OR DELETE ON "aprobaciones"
  FOR EACH STATEMENT EXECUTE FUNCTION rechazar_modificacion_solo_insercion();

CREATE TRIGGER auditoria_solo_insercion
  BEFORE UPDATE OR DELETE ON "auditoria"
  FOR EACH STATEMENT EXECUTE FUNCTION rechazar_modificacion_solo_insercion();
