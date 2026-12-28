-- CreateEnum
CREATE TYPE "LossCause" AS ENUM ('TOO_MUCH_WATER', 'TOO_LITTLE_WATER', 'TOO_LITTLE_LIGHT', 'TOO_MUCH_SUN', 'TOO_COLD', 'DRY_AIR', 'PESTS', 'DISEASE', 'MOVE', 'OLD_AGE');

-- AlterTable
ALTER TABLE "Plant" ADD COLUMN     "endingCause" "LossCause";

-- Only a plant that died has a cause. Prisma can't describe this.
ALTER TABLE "Plant"
  ADD CONSTRAINT "Plant_endingCause_check" CHECK ("endingCause" IS NULL OR ("ending" IS NOT NULL AND "ending" = 'DIED'));
