-- CreateEnum
CREATE TYPE "TipoPadron" AS ENUM ('ESTUDIANTE', 'DOCENTE');

-- AlterTable
ALTER TABLE "padron_estudiantes" ADD COLUMN     "tipo" "TipoPadron" NOT NULL DEFAULT 'ESTUDIANTE',
ALTER COLUMN "anio_ingreso" DROP NOT NULL;

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "debe_cambiar_contrasena" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "padron_estudiantes_tipo_idx" ON "padron_estudiantes"("tipo");

-- Un estudiante tiene año de ingreso; un docente no.
ALTER TABLE "padron_estudiantes"
  ADD CONSTRAINT padron_anio_segun_tipo CHECK (
    (tipo = 'ESTUDIANTE' AND anio_ingreso IS NOT NULL) OR
    (tipo = 'DOCENTE' AND anio_ingreso IS NULL)
  );
