/*
  Warnings:

  - A unique constraint covering the columns `[codigo]` on the table `fuentes_externas` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `codigo` to the `fuentes_externas` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "eventos" ADD COLUMN     "editado_a_mano_en" TIMESTAMP(3),
ADD COLUMN     "fuente_hash" CHAR(64);

-- AlterTable
ALTER TABLE "fuentes_externas" ADD COLUMN     "auto_verificar" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "codigo" VARCHAR(40) NOT NULL,
ADD COLUMN     "ultimo_error" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "fuentes_externas_codigo_key" ON "fuentes_externas"("codigo");
