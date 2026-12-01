-- CreateTable
CREATE TABLE "tokens_refresh" (
    "id" SERIAL NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "familia" UUID NOT NULL,
    "hash" CHAR(64) NOT NULL,
    "expira_en" TIMESTAMP(3) NOT NULL,
    "usado_en" TIMESTAMP(3),
    "revocado_en" TIMESTAMP(3),
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tokens_refresh_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tokens_refresh_hash_key" ON "tokens_refresh"("hash");

-- CreateIndex
CREATE INDEX "tokens_refresh_usuario_id_idx" ON "tokens_refresh"("usuario_id");

-- CreateIndex
CREATE INDEX "tokens_refresh_familia_idx" ON "tokens_refresh"("familia");

-- AddForeignKey
ALTER TABLE "tokens_refresh" ADD CONSTRAINT "tokens_refresh_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
