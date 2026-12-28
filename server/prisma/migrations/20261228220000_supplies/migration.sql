-- CreateEnum
CREATE TYPE "SupplyKind" AS ENUM ('SOIL', 'FERTILIZER', 'OTHER');

-- CreateEnum
CREATE TYPE "SupplyLevel" AS ENUM ('ENOUGH', 'LOW', 'OUT');

-- CreateTable
CREATE TABLE "Supply" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "SupplyKind" NOT NULL,
    "level" "SupplyLevel" NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supply_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Supply_name_key" ON "Supply"("name");
