-- CreateEnum
CREATE TYPE "SoilFeel" AS ENUM ('DAMP', 'RIGHT', 'DRY');

-- AlterTable
ALTER TABLE "Container" ADD COLUMN     "learnFrom" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "SoilCheck" (
    "id" TEXT NOT NULL,
    "containerId" TEXT NOT NULL,
    "checkedOn" DATE NOT NULL,
    "soil" "SoilFeel" NOT NULL,
    "step" INTEGER NOT NULL,
    "askOn" DATE,
    "careId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SoilCheck_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SoilCheck_careId_key" ON "SoilCheck"("careId");

-- CreateIndex
CREATE INDEX "SoilCheck_containerId_idx" ON "SoilCheck"("containerId");

-- AddForeignKey
ALTER TABLE "SoilCheck" ADD CONSTRAINT "SoilCheck_containerId_fkey" FOREIGN KEY ("containerId") REFERENCES "Container"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SoilCheck" ADD CONSTRAINT "SoilCheck_careId_fkey" FOREIGN KEY ("careId") REFERENCES "CareEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Rules Prisma can't describe in schema.prisma.

ALTER TABLE "SoilCheck"
  ADD CONSTRAINT "SoilCheck_step_check" CHECK ("step" BETWEEN -1 AND 1),
  -- Damp soil isn't watered, and any other is.
  ADD CONSTRAINT "SoilCheck_careId_check" CHECK (("soil" = 'DAMP') = ("careId" IS NULL)),
  ADD CONSTRAINT "SoilCheck_askOn_check" CHECK ("askOn" IS NULL OR ("soil" = 'DAMP' AND "askOn" > "checkedOn"));
