-- CreateEnum
CREATE TYPE "PlantEnding" AS ENUM ('DIED', 'GIVEN_AWAY', 'SOLD', 'LOST');

-- CreateEnum
CREATE TYPE "PropagationMethod" AS ENUM ('STEM_CUTTING', 'LEAF_CUTTING', 'DIVISION', 'OFFSET', 'AIR_LAYER', 'OTHER');

-- CreateEnum
CREATE TYPE "PropagationMedium" AS ENUM ('WATER', 'SOIL', 'MOSS', 'PERLITE', 'LECA', 'OTHER');

-- AlterTable
ALTER TABLE "Plant" ADD COLUMN     "endedOn" DATE,
ADD COLUMN     "ending" "PlantEnding",
ADD COLUMN     "endingNotes" TEXT;

-- CreateTable
CREATE TABLE "Propagation" (
    "plantId" TEXT NOT NULL,
    "method" "PropagationMethod" NOT NULL,
    "medium" "PropagationMedium" NOT NULL,
    "startedOn" DATE NOT NULL,
    "rootedOn" DATE,
    "readyOn" DATE,
    "pottedOn" DATE,

    CONSTRAINT "Propagation_pkey" PRIMARY KEY ("plantId")
);

-- AddForeignKey
ALTER TABLE "Propagation" ADD CONSTRAINT "Propagation_plantId_fkey" FOREIGN KEY ("plantId") REFERENCES "Plant"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Rules Prisma can't describe in schema.prisma.

ALTER TABLE "Plant"
  ADD CONSTRAINT "Plant_ending_check" CHECK (("ending" IS NULL) = ("endedOn" IS NULL)),
  ADD CONSTRAINT "Plant_endingNotes_check" CHECK ("endingNotes" IS NULL OR "ending" IS NOT NULL);

-- Each stage comes after the ones before it, whichever of those are known.
ALTER TABLE "Propagation"
  ADD CONSTRAINT "Propagation_rootedOn_check" CHECK ("rootedOn" >= "startedOn"),
  ADD CONSTRAINT "Propagation_readyOn_check" CHECK ("readyOn" >= COALESCE("rootedOn", "startedOn")),
  ADD CONSTRAINT "Propagation_pottedOn_check" CHECK ("pottedOn" >= COALESCE("readyOn", "rootedOn", "startedOn"));

-- A jar of cuttings has its water changed too, so only the other way round still holds.
ALTER TABLE "Postponement" DROP CONSTRAINT "Postponement_kind_check";
ALTER TABLE "Postponement"
  ADD CONSTRAINT "Postponement_kind_check" CHECK ("plantId" IS NULL OR "kind" = 'CHANGE_WATER');
