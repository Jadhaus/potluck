-- AlterTable
ALTER TABLE "Plant" ADD COLUMN     "photoMonths" INTEGER;

-- CreateTable
CREATE TABLE "Photo" (
    "id" TEXT NOT NULL,
    "plantId" TEXT NOT NULL,
    "takenOn" DATE NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Photo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Photo_plantId_takenOn_idx" ON "Photo"("plantId", "takenOn");

-- AddForeignKey
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_plantId_fkey" FOREIGN KEY ("plantId") REFERENCES "Plant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
