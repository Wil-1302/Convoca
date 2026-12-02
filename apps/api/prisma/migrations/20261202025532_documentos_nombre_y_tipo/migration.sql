-- AlterTable
ALTER TABLE "documentos" ADD COLUMN     "nombre_archivo" VARCHAR(255),
ADD COLUMN     "tamano_bytes" INTEGER,
ADD COLUMN     "tipo_mime" VARCHAR(100);
