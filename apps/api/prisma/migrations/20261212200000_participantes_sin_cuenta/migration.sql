-- Participantes que todavia no tienen cuenta (ver docs/modelo-datos.md, "Participantes").
--
-- Un docente que arma una visita tecnica con 30 estudiantes no puede esperar a que todos se
-- registren: los agrega desde el padron. Esa persona entra a "participantes" con padron_id y
-- usuario_id en null; cuando crea su cuenta, la API le pone su usuario_id en la misma
-- transaccion del registro, y ya ve la solicitud en sus tramites.
--
-- La clave (solicitud_id, usuario_id) ya no sirve: usuario_id puede faltar. Pasa a un id
-- propio, con dos unicos que evitan repetir a la misma persona en una solicitud (por cuenta o
-- por fila del padron; los NULL no chocan entre si).

-- AlterTable
ALTER TABLE "participantes" DROP CONSTRAINT "participantes_pkey",
ADD COLUMN     "id" SERIAL NOT NULL,
ADD COLUMN     "padron_id" INTEGER,
ALTER COLUMN "usuario_id" DROP NOT NULL,
ADD CONSTRAINT "participantes_pkey" PRIMARY KEY ("id");

-- CreateIndex
CREATE INDEX "participantes_padron_id_idx" ON "participantes"("padron_id");

-- CreateIndex
CREATE UNIQUE INDEX "participantes_solicitud_id_usuario_id_key" ON "participantes"("solicitud_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "participantes_solicitud_id_padron_id_key" ON "participantes"("solicitud_id", "padron_id");

-- AddForeignKey
ALTER TABLE "participantes" ADD CONSTRAINT "participantes_padron_id_fkey" FOREIGN KEY ("padron_id") REFERENCES "padron_estudiantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Toda fila es alguien: una cuenta, una fila del padron o las dos.
ALTER TABLE "participantes" ADD CONSTRAINT "participantes_cuenta_o_padron"
  CHECK ("usuario_id" IS NOT NULL OR "padron_id" IS NOT NULL);

-- El lider es siempre el solicitante, que tiene cuenta.
ALTER TABLE "participantes" ADD CONSTRAINT "participantes_lider_con_cuenta"
  CHECK ("rol" <> 'LIDER' OR "usuario_id" IS NOT NULL);

-- Los que ya estaban y vienen del padron quedan enlazados a su fila.
UPDATE "participantes" pa
   SET "padron_id" = pe."id"
  FROM "padron_estudiantes" pe
 WHERE pe."usuario_id" = pa."usuario_id";

-- La auditoria identificaba la fila por (solicitud_id, usuario_id); ahora por su id.
DROP TRIGGER auditoria_cambios ON "participantes";
CREATE TRIGGER auditoria_cambios AFTER INSERT OR UPDATE OR DELETE ON "participantes"
  FOR EACH ROW EXECUTE FUNCTION registrar_auditoria('id');
