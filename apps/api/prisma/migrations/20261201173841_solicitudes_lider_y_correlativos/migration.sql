-- RESPONSABLE pasa a llamarse LIDER. Prisma lo generaria como quitar un valor y crear
-- otro (con un cast que falla sobre las filas existentes); un RENAME VALUE conserva los
-- datos y es instantaneo.
ALTER TYPE "RolParticipante" RENAME VALUE 'RESPONSABLE' TO 'LIDER';

-- Contador de codigos por tipo y anio. Sin trigger de auditoria a proposito (es un
-- contador); el test de auditoria lo excluye.
-- CreateTable
CREATE TABLE "correlativos_solicitud" (
    "tipo_tramite_id" INTEGER NOT NULL,
    "anio" SMALLINT NOT NULL,
    "ultimo" INTEGER NOT NULL,

    CONSTRAINT "correlativos_solicitud_pkey" PRIMARY KEY ("tipo_tramite_id","anio")
);

-- AddForeignKey
ALTER TABLE "correlativos_solicitud" ADD CONSTRAINT "correlativos_solicitud_tipo_tramite_id_fkey" FOREIGN KEY ("tipo_tramite_id") REFERENCES "tipos_tramite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
