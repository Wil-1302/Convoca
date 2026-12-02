-- AlterEnum
ALTER TYPE "Decision" ADD VALUE 'OMITIDA';

-- AlterTable
ALTER TABLE "aprobaciones" ALTER COLUMN "aprobador_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "solicitudes" ADD COLUMN     "fecha_retorno" DATE,
ADD COLUMN     "fecha_salida" DATE,
ADD COLUMN     "paso_iniciado_en" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "tipos_tramite" ADD COLUMN     "pide_fechas" BOOLEAN NOT NULL DEFAULT false;
