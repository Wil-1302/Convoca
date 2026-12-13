
-- AlterTable
ALTER TABLE "aprobaciones" ADD COLUMN     "campos_observados" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "monto_aprobado" DECIMAL(10,2);

-- CreateTable
CREATE TABLE "reenvios" (
    "id" SERIAL NOT NULL,
    "solicitud_id" INTEGER NOT NULL,
    "paso" SMALLINT NOT NULL,
    "reenviada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reenvios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "periodos_academicos" (
    "id" SERIAL NOT NULL,
    "nombre" VARCHAR(20) NOT NULL,
    "inicio" DATE NOT NULL,
    "fin" DATE NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "periodos_academicos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reenvios_solicitud_id_idx" ON "reenvios"("solicitud_id");

-- CreateIndex
CREATE UNIQUE INDEX "periodos_academicos_nombre_key" ON "periodos_academicos"("nombre");

-- AddForeignKey
ALTER TABLE "reenvios" ADD CONSTRAINT "reenvios_solicitud_id_fkey" FOREIGN KEY ("solicitud_id") REFERENCES "solicitudes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Reglas que Prisma no expresa
-- ---------------------------------------------------------------------------

-- Los campos marcados solo van con una observacion; el monto, solo con una aprobacion, y
-- positivo. (Las filas viejas quedan con campos vacios y sin monto.)
ALTER TABLE "aprobaciones" ADD CONSTRAINT "aprobaciones_campos_solo_al_observar"
  CHECK (coalesce(cardinality("campos_observados"), 0) = 0 OR "decision" = 'OBSERVADA');
ALTER TABLE "aprobaciones" ADD CONSTRAINT "aprobaciones_monto_solo_al_aprobar"
  CHECK ("monto_aprobado" IS NULL OR ("decision" = 'APROBADA' AND "monto_aprobado" > 0));

-- Los reenvios son historia: solo insercion, como aprobaciones.
CREATE TRIGGER reenvios_solo_insercion
  BEFORE UPDATE OR DELETE ON "reenvios"
  FOR EACH STATEMENT EXECUTE FUNCTION rechazar_modificacion_solo_insercion();

-- Un periodo termina despues de empezar, y dos periodos no se solapan.
ALTER TABLE "periodos_academicos" ADD CONSTRAINT "periodos_academicos_fechas"
  CHECK ("fin" >= "inicio");
ALTER TABLE "periodos_academicos" ADD CONSTRAINT "periodos_academicos_sin_solaparse"
  EXCLUDE USING gist (daterange("inicio", "fin", '[]') WITH &&);

-- Auditoria (toda tabla nueva lleva su trigger).
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "reenvios"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "periodos_academicos"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
