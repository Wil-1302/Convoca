-- AlterTable
ALTER TABLE "eventos" ADD COLUMN     "motivo_rechazo" TEXT;

-- AlterTable
ALTER TABLE "solicitudes" ADD COLUMN     "docente_responsable_id" INTEGER;

-- AlterTable
ALTER TABLE "tokens_refresh" ADD COLUMN     "sucesor_cifrado" TEXT,
ADD COLUMN     "sucesor_id" INTEGER;

-- CreateIndex
CREATE INDEX "solicitudes_docente_responsable_id_idx" ON "solicitudes"("docente_responsable_id");

-- AddForeignKey
ALTER TABLE "solicitudes" ADD CONSTRAINT "solicitudes_docente_responsable_id_fkey" FOREIGN KEY ("docente_responsable_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
