-- AlterEnum
ALTER TYPE "Canal" ADD VALUE 'APP';

-- AlterTable
ALTER TABLE "notificaciones" ALTER COLUMN "canal" SET DEFAULT 'APP';
