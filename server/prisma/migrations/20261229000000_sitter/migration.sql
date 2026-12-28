-- AlterEnum
ALTER TYPE "CareSource" ADD VALUE 'SITTER';

-- AlterTable
ALTER TABLE "Trip" ADD COLUMN     "sitterKey" TEXT,
ADD COLUMN     "sitterNotes" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Trip_sitterKey_key" ON "Trip"("sitterKey");
