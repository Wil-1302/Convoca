-- CLAUDE.md: toda tabla nueva lleva su trigger auditoria_cambios. correlativos_solicitud
-- se creo sin el; se agrega aqui (la migracion que la creo ya estaba aplicada).
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "correlativos_solicitud"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('tipo_tramite_id', 'anio');
