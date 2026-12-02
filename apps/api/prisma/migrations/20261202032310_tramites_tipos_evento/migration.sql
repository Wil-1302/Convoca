-- Tipos de evento desde los que se puede pedir cada tramite: dato, no codigo de la web.
ALTER TABLE "tipos_tramite" ADD COLUMN     "tipos_evento" "TipoEvento"[] DEFAULT ARRAY[]::"TipoEvento"[];

-- Los tramites que ya existen (los de la semilla) reciben su lista antes de exigirla.
UPDATE "tipos_tramite" SET "tipos_evento" = ARRAY['HACKATON', 'CONCURSO']::"TipoEvento"[]
  WHERE "codigo" = 'HACKATON';
UPDATE "tipos_tramite" SET "tipos_evento" = ARRAY['CONGRESO', 'TALLER', 'FERIA']::"TipoEvento"[]
  WHERE "codigo" = 'CONGRESO';
UPDATE "tipos_tramite"
  SET "tipos_evento" = ARRAY['HACKATON', 'CONGRESO', 'CONCURSO', 'BECA', 'TALLER', 'FERIA', 'OTRO']::"TipoEvento"[]
  WHERE "codigo" IN ('APOYO_ECONOMICO', 'JUSTIFICACION');
UPDATE "tipos_tramite" SET "tipos_evento" = ARRAY[]::"TipoEvento"[] WHERE "tipos_evento" IS NULL;

-- Un tramite que requiere evento tiene que poder pedirse desde alguno.
ALTER TABLE "tipos_tramite" ADD CONSTRAINT "tipos_tramite_evento_con_tipos"
  CHECK (NOT "requiere_evento" OR COALESCE(cardinality("tipos_evento"), 0) > 0);
