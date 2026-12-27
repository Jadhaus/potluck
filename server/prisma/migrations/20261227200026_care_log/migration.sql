-- CreateEnum
CREATE TYPE "CareKind" AS ENUM ('WATER', 'FERTILIZE', 'FLUSH', 'FRESH_SOIL', 'ROTATE', 'PRUNE', 'CLEAN_LEAVES', 'MIST', 'CUSTOM');

-- CreateEnum
CREATE TYPE "CareSource" AS ENUM ('APP', 'ASSISTANT', 'SENSOR', 'IMPORT');

-- CreateTable
CREATE TABLE "CareEntry" (
    "id" TEXT NOT NULL,
    "kind" "CareKind" NOT NULL,
    "containerId" TEXT,
    "plantId" TEXT,
    "doneOn" DATE NOT NULL,
    "amountMl" INTEGER,
    "customName" TEXT,
    "notes" TEXT,
    "source" "CareSource" NOT NULL DEFAULT 'APP',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CareEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CareEntry_containerId_doneOn_idx" ON "CareEntry"("containerId", "doneOn");

-- CreateIndex
CREATE INDEX "CareEntry_plantId_doneOn_idx" ON "CareEntry"("plantId", "doneOn");

-- AddForeignKey
ALTER TABLE "CareEntry" ADD CONSTRAINT "CareEntry_containerId_fkey" FOREIGN KEY ("containerId") REFERENCES "Container"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CareEntry" ADD CONSTRAINT "CareEntry_plantId_fkey" FOREIGN KEY ("plantId") REFERENCES "Plant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Rules Prisma can't describe in schema.prisma.

ALTER TABLE "CareEntry"
  -- Care of a pot or of a plant, never both or neither.
  ADD CONSTRAINT "CareEntry_target_check" CHECK (("containerId" IS NULL) <> ("plantId" IS NULL)),
  ADD CONSTRAINT "CareEntry_plant_care_check" CHECK ("plantId" IS NOT NULL OR "kind" NOT IN ('PRUNE', 'CLEAN_LEAVES', 'MIST')),
  ADD CONSTRAINT "CareEntry_amount_check" CHECK ("amountMl" IS NULL OR ("kind" = 'WATER' AND "amountMl" > 0)),
  ADD CONSTRAINT "CareEntry_custom_check" CHECK (("kind" = 'CUSTOM') = ("customName" IS NOT NULL));
